-- T-3.3 (part B): what a group does together. Split expenses and settle up, group chat,
-- polls and a shared packing list. Builds on part A's roles (private.is_trip_member & co.).
--
-- Splits are in the expense's own currency and always add up to its amount. The app shows
-- balances in each member's home currency (Frankfurter rates), so nothing here converts.

-- ── Split expenses ────────────────────────────────────────────────────

create type public.split_method as enum ('equal', 'percent', 'custom');

-- How the payer split it, so the form reopens the same way. null = not split.
alter table public.expenses add column split_method public.split_method;
alter table public.expenses add constraint expenses_trip_id_id_key unique (trip_id, id);

-- Written only by set_expense_splits; members may only mark shares settled.
create table public.expense_splits (
  expense_id uuid not null,
  trip_id uuid not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  share numeric(12, 2) not null check (share > 0),
  settled boolean not null default false,
  settled_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (expense_id, user_id),
  foreign key (trip_id, expense_id) references public.expenses (trip_id, id) on delete cascade,
  check (settled = (settled_at is not null))
);

create index expense_splits_trip_user_idx on public.expense_splits (trip_id, user_id);
create index expense_splits_user_idx on public.expense_splits (user_id);

create function private.is_in_split(p_expense uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.expense_splits s
    where s.expense_id = p_expense and s.user_id = (select auth.uid())
  );
$$;

create function private.is_payer(p_expense uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.expenses e
    where e.id = p_expense and e.payer_id = (select auth.uid())
  );
$$;

-- Changing what was split would leave shares that no longer add up: clear the split first.
create function private.expenses_keep_split_amount()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.expense_splits s where s.expense_id = old.id) then
    raise exception 'has_splits' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger expenses_keep_split_amount
  before update of amount, currency, trip_id on public.expenses
  for each row
  when (
    old.amount is distinct from new.amount
    or old.currency is distinct from new.currency
    or old.trip_id is distinct from new.trip_id
  )
  execute function private.expenses_keep_split_amount();

-- settled_at follows settled.
create function private.expense_splits_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.settled_at := case
    when not new.settled then null
    when old.settled then old.settled_at
    else now()
  end;
  return new;
end;
$$;

create trigger expense_splits_before_update
  before update of settled on public.expense_splits
  for each row execute function private.expense_splits_before_update();

alter table public.expense_splits enable row level security;

-- Members see the group's balances; people who left still see their own shares.
create policy "Members, the payer and the person in the split can read splits"
  on public.expense_splits for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or private.is_trip_member(trip_id)
    or private.is_payer(expense_id)
  );

create policy "The payer or the person in the split can mark it settled"
  on public.expense_splits for update
  to authenticated
  using (user_id = (select auth.uid()) or private.is_payer(expense_id))
  with check (user_id = (select auth.uid()) or private.is_payer(expense_id));

revoke insert, update, delete on public.expense_splits from authenticated, anon;
grant update (settled) on public.expense_splits to authenticated;

/**
 * Split my expense between joined members: p_splits = [{"user_id": "…", "share": 12.50}, …],
 * shares in the expense currency adding up to its amount. [] removes the split.
 * Refused once someone has settled their share.
 */
create function public.set_expense_splits(
  p_expense_id uuid,
  p_method public.split_method,
  p_splits jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_signed_in();
  expense public.expenses;
begin
  select e.* into expense from public.expenses e where e.id = p_expense_id for update;
  if expense.id is null or expense.payer_id <> uid then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not private.is_trip_contributor(expense.trip_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if exists (select 1 from public.expense_splits s where s.expense_id = p_expense_id and s.settled) then
    raise exception 'settled_splits' using errcode = '23514';
  end if;
  if jsonb_typeof(p_splits) is distinct from 'array' then
    raise exception 'invalid_split' using errcode = '22023';
  end if;

  delete from public.expense_splits s where s.expense_id = p_expense_id;

  if jsonb_array_length(p_splits) = 0 then
    update public.expenses e set split_method = null where e.id = p_expense_id;
    return;
  end if;

  if p_method is null or exists (
    select 1
    from jsonb_to_recordset(p_splits) as x(user_id uuid, share numeric)
    where x.user_id is null or x.share is null or x.share <= 0 or x.share <> round(x.share, 2)
  ) or (
    select count(*) <> count(distinct x.user_id)
    from jsonb_to_recordset(p_splits) as x(user_id uuid, share numeric)
  ) then
    raise exception 'invalid_split' using errcode = '22023';
  end if;

  if (select sum(x.share) from jsonb_to_recordset(p_splits) as x(user_id uuid, share numeric))
    <> expense.amount then
    raise exception 'split_mismatch' using errcode = '22023';
  end if;

  if exists (
    select 1 from jsonb_to_recordset(p_splits) as x(user_id uuid, share numeric)
    where not exists (
      select 1 from public.trip_members m
      where m.trip_id = expense.trip_id and m.user_id = x.user_id and m.status = 'joined'
    )
  ) then
    raise exception 'not_member' using errcode = '23514';
  end if;

  insert into public.expense_splits (expense_id, trip_id, user_id, share)
  select p_expense_id, expense.trip_id, x.user_id, x.share
  from jsonb_to_recordset(p_splits) as x(user_id uuid, share numeric);

  update public.expenses e set split_method = p_method where e.id = p_expense_id;
end;
$$;

/** Settle up with one person: every open share between us on this trip, both ways. */
create function public.settle_up(p_trip_id uuid, p_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_signed_in();
  settled_count integer;
begin
  if p_user_id = uid then
    raise exception 'invalid_split' using errcode = '22023';
  end if;

  update public.expense_splits s
  set settled = true
  from public.expenses e
  where e.id = s.expense_id
    and s.trip_id = p_trip_id
    and not s.settled
    and (
      (e.payer_id = uid and s.user_id = p_user_id)
      or (e.payer_id = p_user_id and s.user_id = uid)
    );
  get diagnostics settled_count = row_count;
  return settled_count;
end;
$$;

/**
 * Open (unsettled) debts on a trip, summed per debtor, creditor and currency. Members get the
 * whole group; someone who left gets only their own debts.
 */
create function public.trip_balances(p_trip_id uuid)
returns table (debtor_id uuid, creditor_id uuid, currency text, amount numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select s.user_id, e.payer_id, e.currency::text, sum(s.share)
  from public.expense_splits s
  join public.expenses e on e.id = s.expense_id
  where s.trip_id = p_trip_id
    and not s.settled
    and s.user_id <> e.payer_id
    and (
      private.is_trip_member(p_trip_id)
      or (select auth.uid()) in (s.user_id, e.payer_id)
    )
  group by s.user_id, e.payer_id, e.currency;
$$;

-- Split expenses are shown to the whole group (and to anyone in the split who has left), with
-- the step link only when that step is visible to them.
create or replace view public.shared_expenses with (security_barrier = true) as
select
  e.id,
  e.trip_id,
  e.trip_day_id,
  case
    when e.step_id is null or e.payer_id = (select auth.uid()) or private.can_see_step(e.step_id)
      then e.step_id
  end as step_id,
  e.payer_id,
  e.amount,
  e.currency,
  e.amount_home,
  e.home_currency,
  e.category,
  case
    when e.payer_id = (select auth.uid())
      or private.stricter(t.visibility, e.visibility) = 'public'
      or sv.split_visible
      then e.note
  end as note,
  e.spent_at,
  private.stricter(t.visibility, e.visibility) as visibility,
  e.created_at,
  e.split_method
from public.expenses e
join public.trips t on t.id = e.trip_id
cross join lateral (
  select e.split_method is not null
    and (private.is_trip_member(t.id) or private.is_in_split(e.id)) as split_visible
) sv
where e.payer_id = (select auth.uid())
  or sv.split_visible
  or (
    (
      private.outsider_sees(t.id, t.owner_id, e.payer_id, private.stricter(t.visibility, e.visibility))
      or private.member_sees(t.id, e.visibility)
    )
    and (e.step_id is null or private.can_see_step(e.step_id))
  );

-- ── Group chat ────────────────────────────────────────────────────────

-- Events (P-4.1) add event_id and make trip_id optional.
create table public.messages (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  sender_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text check (char_length(body) between 1 and 4000),
  -- A photo from the trip; removing the photo removes the message.
  media_id uuid references public.media (id) on delete cascade,
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  check (body is not null or media_id is not null)
);

create index messages_trip_created_idx on public.messages (trip_id, created_at desc, id);
create index messages_sender_idx on public.messages (sender_id);

create function private.messages_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.edited_at := null;
  elsif new.body is distinct from old.body then
    new.edited_at := now();
  end if;
  return new;
end;
$$;

create trigger messages_before_write
  before insert or update on public.messages
  for each row execute function private.messages_before_write();

alter table public.messages enable row level security;

-- Viewers chat too.
create policy "Members read the group chat"
  on public.messages for select
  to authenticated
  using (private.is_trip_member(trip_id));

create policy "Members post as themselves, with their own photos"
  on public.messages for insert
  to authenticated
  with check (
    sender_id = (select auth.uid())
    and private.is_trip_member(trip_id)
    and (media_id is null or exists (
      select 1 from public.media m
      where m.id = media_id and m.owner_id = (select auth.uid()) and m.trip_id = messages.trip_id
    ))
  );

create policy "Senders edit their messages"
  on public.messages for update
  to authenticated
  using (sender_id = (select auth.uid()) and private.is_trip_member(trip_id))
  with check (sender_id = (select auth.uid()));

create policy "Senders and managers delete messages"
  on public.messages for delete
  to authenticated
  using (sender_id = (select auth.uid()) or private.is_trip_manager(trip_id));

revoke insert, update on public.messages from authenticated, anon;
grant insert (trip_id, body, media_id) on public.messages to authenticated;
grant update (body) on public.messages to authenticated;

-- ── Polls ─────────────────────────────────────────────────────────────

create table public.polls (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  created_by uuid not null references public.profiles (id) on delete cascade,
  question text not null check (char_length(question) between 1 and 200),
  allows_multiple boolean not null default false,
  closes_at timestamptz, -- null = open until closed
  created_at timestamptz not null default now()
);

create index polls_trip_created_idx on public.polls (trip_id, created_at desc);

create table public.poll_options (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 120),
  position smallint not null check (position between 0 and 9),
  unique (poll_id, position),
  unique (poll_id, id)
);

create table public.poll_votes (
  poll_id uuid not null,
  option_id uuid not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (option_id, user_id),
  foreign key (poll_id, option_id) references public.poll_options (poll_id, id) on delete cascade
);

create index poll_votes_poll_user_idx on public.poll_votes (poll_id, user_id);

create function private.can_view_poll(p_poll uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.polls p where p.id = p_poll and private.is_trip_member(p.trip_id)
  );
$$;

create function private.can_manage_poll(p_poll uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.polls p
    where p.id = p_poll
      and private.is_trip_member(p.trip_id)
      and (p.created_by = (select auth.uid()) or private.is_trip_manager(p.trip_id))
  );
$$;

alter table public.polls enable row level security;
alter table public.poll_options enable row level security;
alter table public.poll_votes enable row level security;

create policy "Members see the trip's polls"
  on public.polls for select
  to authenticated
  using (private.is_trip_member(trip_id));

create policy "The poll's creator or a manager closes it"
  on public.polls for update
  to authenticated
  using (private.can_manage_poll(id))
  with check (private.can_manage_poll(id));

create policy "The poll's creator or a manager deletes it"
  on public.polls for delete
  to authenticated
  using (private.can_manage_poll(id));

create policy "Members see poll options"
  on public.poll_options for select
  to authenticated
  using (private.can_view_poll(poll_id));

create policy "Members see who voted"
  on public.poll_votes for select
  to authenticated
  using (private.can_view_poll(poll_id));

-- Polls and votes are written by create_poll and vote_in_poll; only closing is direct.
revoke insert, update, delete on public.poll_options, public.poll_votes from authenticated, anon;
revoke insert, update on public.polls from authenticated, anon;
grant update (closes_at) on public.polls to authenticated;

/** A poll with 2–10 options (dates, places, anything). Members and organizers, not viewers. */
create function public.create_poll(
  p_trip_id uuid,
  p_question text,
  p_options text[],
  p_allows_multiple boolean default false,
  p_closes_at timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_signed_in();
  poll_id uuid;
begin
  if not private.is_trip_contributor(p_trip_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if coalesce(cardinality(p_options), 0) not between 2 and 10
    or p_closes_at <= now()
    or exists (select 1 from unnest(p_options) o where o is null or btrim(o) = '') then
    raise exception 'invalid_poll' using errcode = '22023';
  end if;

  insert into public.polls (trip_id, created_by, question, allows_multiple, closes_at)
  values (p_trip_id, uid, btrim(p_question), p_allows_multiple, p_closes_at)
  returning id into poll_id;

  insert into public.poll_options (poll_id, label, position)
  select poll_id, btrim(o.label), (o.n - 1)::smallint
  from unnest(p_options) with ordinality as o(label, n);

  return poll_id;
end;
$$;

/** Replace my vote with these options ([] removes it). Viewers vote too. */
create function public.vote_in_poll(p_poll_id uuid, p_option_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_signed_in();
  poll public.polls;
begin
  -- Locked, so two quick taps can't leave two votes on a single-choice poll.
  select p.* into poll from public.polls p where p.id = p_poll_id for no key update;
  if poll.id is null or not private.is_trip_member(poll.trip_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if poll.closes_at is not null and poll.closes_at <= now() then
    raise exception 'poll_closed' using errcode = '23514';
  end if;
  if (not poll.allows_multiple and cardinality(p_option_ids) > 1)
    or exists (
      select 1 from unnest(p_option_ids) o(id)
      where not exists (select 1 from public.poll_options po where po.id = o.id and po.poll_id = p_poll_id)
    ) then
    raise exception 'invalid_vote' using errcode = '22023';
  end if;

  delete from public.poll_votes v where v.poll_id = p_poll_id and v.user_id = uid;
  insert into public.poll_votes (poll_id, option_id, user_id)
  select distinct p_poll_id, o.id, uid from unnest(p_option_ids) o(id);
end;
$$;

-- ── Packing list ──────────────────────────────────────────────────────

create table public.packing_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  created_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 120),
  quantity smallint not null default 1 check (quantity between 1 and 99),
  -- Who brings it; null = anyone.
  assigned_to uuid references public.profiles (id) on delete set null,
  is_checked boolean not null default false,
  checked_by uuid references public.profiles (id) on delete set null,
  checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index packing_items_trip_created_idx on public.packing_items (trip_id, created_at, id);

-- Anyone in the group can check items off or take them on; only the person who added an item
-- (or a manager) renames it. Checked by/at are set here.
create function private.packing_items_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.assigned_to is not null and not exists (
    select 1 from public.trip_members m
    where m.trip_id = new.trip_id and m.user_id = new.assigned_to and m.status = 'joined'
  ) then
    raise exception 'not_member' using errcode = '23514';
  end if;

  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    new.created_at := now();
  elsif (new.label, new.quantity) is distinct from (old.label, old.quantity)
    and old.created_by <> auth.uid()
    and not private.is_trip_manager(old.trip_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if tg_op = 'INSERT' or new.is_checked is distinct from old.is_checked then
    new.checked_by := case when new.is_checked then auth.uid() end;
    new.checked_at := case when new.is_checked then now() end;
  end if;
  return new;
end;
$$;

create trigger packing_items_before_write
  before insert or update on public.packing_items
  for each row execute function private.packing_items_before_write();

create trigger packing_items_set_updated_at
  before update on public.packing_items
  for each row execute function private.set_updated_at();

alter table public.packing_items enable row level security;

create policy "Members see the packing list"
  on public.packing_items for select
  to authenticated
  using (private.is_trip_member(trip_id));

create policy "Contributors add items"
  on public.packing_items for insert
  to authenticated
  with check (private.is_trip_contributor(trip_id));

create policy "Contributors check off and edit items"
  on public.packing_items for update
  to authenticated
  using (private.is_trip_contributor(trip_id))
  with check (private.is_trip_contributor(trip_id));

create policy "The item's creator or a manager deletes it"
  on public.packing_items for delete
  to authenticated
  using (
    private.is_trip_contributor(trip_id)
    and (created_by = (select auth.uid()) or private.is_trip_manager(trip_id))
  );

revoke insert, update on public.packing_items from authenticated, anon;
grant insert (trip_id, label, quantity, assigned_to, is_checked) on public.packing_items to authenticated;
grant update (label, quantity, assigned_to, is_checked) on public.packing_items to authenticated;

-- ── Realtime (postgres_changes applies the policies above per subscriber) ──

alter publication supabase_realtime add table
  public.messages,
  public.poll_votes,
  public.packing_items;

-- ── Grants ────────────────────────────────────────────────────────────

revoke execute on function
  private.is_in_split(uuid),
  private.is_payer(uuid),
  private.can_view_poll(uuid),
  private.can_manage_poll(uuid),
  public.set_expense_splits(uuid, public.split_method, jsonb),
  public.settle_up(uuid, uuid),
  public.trip_balances(uuid),
  public.create_poll(uuid, text, text[], boolean, timestamptz),
  public.vote_in_poll(uuid, uuid[])
from public, anon;

grant execute on function
  private.is_in_split(uuid),
  private.is_payer(uuid),
  private.can_view_poll(uuid),
  private.can_manage_poll(uuid),
  public.set_expense_splits(uuid, public.split_method, jsonb),
  public.settle_up(uuid, uuid),
  public.trip_balances(uuid),
  public.create_poll(uuid, text, text[], boolean, timestamptz),
  public.vote_in_poll(uuid, uuid[])
to authenticated;
