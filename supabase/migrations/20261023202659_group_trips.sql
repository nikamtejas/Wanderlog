-- T-3.3 (part A): group trips. Members with roles, invite links (QR uses the same token),
-- invites by username and join requests for open trips. Members add their own steps, media,
-- expenses and diary entries; the owner and co-organizers manage members, invites and settings.
--
-- Each member's own privacy still applies inside the group: you see your own content exactly,
-- everyone else's (the trip owner's too) through the shared_* views, blurred to its
-- location_precision, after publish_after, and never inside the author's hidden zones.
-- Part B adds expense_splits, messages, polls and packing_items.

create extension if not exists pgcrypto with schema extensions;

create type public.trip_role as enum ('owner', 'co_organizer', 'member', 'viewer');
create type public.member_status as enum ('invited', 'requested', 'joined', 'left');

-- Open trips accept join requests (approved by the owner or a co-organizer).
alter table public.trips add column allow_join_requests boolean not null default false;

-- ── Tables (before the helpers, which read them) ──────────────────────

-- Written only by the functions below, never directly by the app.
create table public.trip_members (
  trip_id uuid not null references public.trips (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.trip_role not null default 'member',
  status public.member_status not null,
  -- Index into the app's member palette, for the shared map.
  color smallint not null default 0 check (color between 0 and 11),
  invited_by uuid references public.profiles (id) on delete set null,
  joined_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (trip_id, user_id),
  check (status <> 'joined' or joined_at is not null)
);

create unique index trip_members_one_owner_idx on public.trip_members (trip_id) where role = 'owner';
-- Roster and request inbox per trip; "my group trips" and "my invitations" per user.
create index trip_members_trip_idx on public.trip_members (trip_id, status, created_at desc);
create index trip_members_user_idx on public.trip_members (user_id, status, created_at desc);

create trigger trip_members_set_updated_at
  before update on public.trip_members
  for each row execute function private.set_updated_at();

create table public.trip_invites (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  token text not null unique default encode(extensions.gen_random_bytes(16), 'hex'),
  -- Co-organizers are only ever promoted by the owner, never invited by link.
  role public.trip_role not null default 'member' check (role in ('member', 'viewer')),
  created_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  max_uses integer check (max_uses between 1 and 50), -- null = until it expires
  use_count integer not null default 0 check (use_count >= 0),
  revoked_at timestamptz,
  check (expires_at > created_at and expires_at <= created_at + interval '30 days')
);

create index trip_invites_trip_idx on public.trip_invites (trip_id, created_at desc);

-- ── Helpers ───────────────────────────────────────────────────────────

/** The current user's role on a trip they have joined; null otherwise. */
create function private.trip_role(p_trip uuid)
returns public.trip_role
language sql
stable
security definer
set search_path = ''
as $$
  select m.role from public.trip_members m
  where m.trip_id = p_trip and m.user_id = (select auth.uid()) and m.status = 'joined';
$$;

create function private.is_trip_member(p_trip uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.trip_role(p_trip) is not null;
$$;

-- May add steps, media, expenses and diary entries (viewers only read and, in part B, chat).
create function private.is_trip_contributor(p_trip uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.trip_role(p_trip) in ('owner', 'co_organizer', 'member'), false);
$$;

-- Manages members, invites and trip settings.
create function private.is_trip_manager(p_trip uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.trip_role(p_trip) in ('owner', 'co_organizer'), false);
$$;

-- Fellow members see everything in the trip except what its author marked 'private',
-- whatever the trip's own visibility (that one is for people outside the group).
create function private.member_sees(p_trip uuid, p_visibility public.visibility)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_trip_member(p_trip) and coalesce(p_visibility, 'public') <> 'private';
$$;

-- Outside the group, a member's content follows the trip's visibility and also the member's own
-- account: a private account's content is shown only to that member's followers.
create function private.author_open(p_author uuid, p_trip_owner uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_author = p_trip_owner
    or not private.is_private_profile(p_author)
    or private.is_follower(p_author);
$$;

-- Outsider rule for one item: the trip owner never sees members' content this way (can_see
-- always lets the trip owner in), only through member_sees.
create function private.outsider_sees(
  p_trip uuid,
  p_trip_owner uuid,
  p_author uuid,
  p_visibility public.visibility
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_trip_owner <> (select auth.uid())
    and private.can_see(p_trip_owner, p_trip, p_visibility)
    and private.author_open(p_author, p_trip_owner);
$$;

-- ── Trips: members and invitees can read them ─────────────────────────

create or replace function private.can_view_trip(p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.trips t
    where t.id = p_trip_id and private.can_see(t.owner_id, t.id, t.visibility)
  ) or exists (
    select 1 from public.trip_members m
    where m.trip_id = p_trip_id
      and m.user_id = (select auth.uid())
      and m.status in ('joined', 'invited')
  );
$$;

drop policy "Trips are readable by who their visibility allows" on public.trips;
create policy "Trips are readable by members, invitees and who their visibility allows"
  on public.trips for select
  to authenticated
  using (private.can_view_trip(id));

drop policy "Owners can update their trips" on public.trips;
create policy "Owners and co-organizers can update trip settings"
  on public.trips for update
  to authenticated
  using (private.is_trip_manager(id))
  with check (private.is_trip_manager(id));

-- Co-organizers may edit a trip, but it stays its owner's.
create function private.trips_keep_owner()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'A trip''s owner can''t change' using errcode = '42501';
end;
$$;

create trigger trips_keep_owner
  before update of owner_id on public.trips
  for each row
  when (old.owner_id is distinct from new.owner_id)
  execute function private.trips_keep_owner();

-- Every trip has its owner as the first member.
create function private.add_trip_owner_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.trip_members (trip_id, user_id, role, status, color, joined_at)
  values (new.id, new.owner_id, 'owner', 'joined', 0, now());
  return null;
end;
$$;

create trigger trips_add_owner_member
  after insert on public.trips
  for each row execute function private.add_trip_owner_member();

insert into public.trip_members (trip_id, user_id, role, status, color, joined_at, created_at)
select t.id, t.owner_id, 'owner', 'joined', 0, t.created_at, t.created_at
from public.trips t;

-- ── Member access to trip content ─────────────────────────────────────

-- Days: members add the days their steps need; the owner and co-organizers fix them.
drop policy "Trip owners can add days" on public.trip_days;
drop policy "Trip owners can update days" on public.trip_days;
drop policy "Trip owners can delete days" on public.trip_days;

create policy "Contributors can add days"
  on public.trip_days for insert
  to authenticated
  with check (private.is_trip_contributor(trip_id));

create policy "Managers can update days"
  on public.trip_days for update
  to authenticated
  using (private.is_trip_manager(trip_id))
  with check (private.is_trip_manager(trip_id));

create policy "Managers can delete days"
  on public.trip_days for delete
  to authenticated
  using (private.is_trip_manager(trip_id));

-- Steps: the base table is the author's alone (others read shared_steps).
drop policy "Trip owners can read steps" on public.steps;
drop policy "Trip owners can add steps" on public.steps;
drop policy "Trip owners can update steps" on public.steps;
drop policy "Trip owners can delete steps" on public.steps;

create policy "Authors can read their steps"
  on public.steps for select
  to authenticated
  using (author_id = (select auth.uid()));

create policy "Contributors can add their own steps"
  on public.steps for insert
  to authenticated
  with check (author_id = (select auth.uid()) and private.is_trip_contributor(trip_id));

create policy "Authors can update their steps"
  on public.steps for update
  to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()) and private.is_trip_contributor(trip_id));

create policy "Authors can delete their steps"
  on public.steps for delete
  to authenticated
  using (author_id = (select auth.uid()));

-- Media
drop policy "Trip owners can add media" on public.media;
drop policy "Owners can update their media" on public.media;

create policy "Contributors can add their own media"
  on public.media for insert
  to authenticated
  with check (owner_id = (select auth.uid()) and private.is_trip_contributor(trip_id));

create policy "Owners can update their media"
  on public.media for update
  to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and private.is_trip_contributor(trip_id));

-- Expenses
drop policy "Payers can read their expenses" on public.expenses;
drop policy "Trip owners can add expenses" on public.expenses;
drop policy "Payers can update their expenses" on public.expenses;
drop policy "Payers can delete their expenses" on public.expenses;

create policy "Payers can read their expenses"
  on public.expenses for select
  to authenticated
  using (payer_id = (select auth.uid()));

create policy "Contributors can add their own expenses"
  on public.expenses for insert
  to authenticated
  with check (payer_id = (select auth.uid()) and private.is_trip_contributor(trip_id));

create policy "Payers can update their expenses"
  on public.expenses for update
  to authenticated
  using (payer_id = (select auth.uid()))
  with check (payer_id = (select auth.uid()) and private.is_trip_contributor(trip_id));

create policy "Payers can delete their expenses"
  on public.expenses for delete
  to authenticated
  using (payer_id = (select auth.uid()));

-- Diary: still private by default. An author opts in per entry to the group's shared diary.
alter table public.diary_entries add column shared boolean not null default false;

drop policy "Trip owners can write their own diary entries" on public.diary_entries;
drop policy "Authors can update their own diary entries" on public.diary_entries;

create policy "Members can read shared diary entries"
  on public.diary_entries for select
  to authenticated
  using (shared and private.is_trip_member(trip_id));

create policy "Contributors can write their own diary entries"
  on public.diary_entries for insert
  to authenticated
  with check (author_id = (select auth.uid()) and private.is_trip_contributor(trip_id));

create policy "Authors can update their own diary entries"
  on public.diary_entries for update
  to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()) and private.is_trip_contributor(trip_id));

-- ── Privacy rules with members (same signatures, so the views pick them up) ──

-- Mine, or (allowed for outsiders or fellow members) and published and outside the author's zones.
create or replace function private.can_see_step(p_step uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.steps s
    join public.trips t on t.id = s.trip_id
    where s.id = p_step
      and (
        s.author_id = (select auth.uid())
        or (
          (
            private.outsider_sees(t.id, t.owner_id, s.author_id, private.stricter(t.visibility, s.visibility))
            or private.member_sees(t.id, s.visibility)
          )
          and (s.publish_after is null or s.publish_after <= now())
          and not private.in_hidden_zone(s.author_id, s.location)
        )
      )
  );
$$;

-- "mine" is now the author only: the trip owner sees members' steps blurred like everyone else.
create or replace view public.shared_steps with (security_barrier = true) as
select
  s.id,
  s.trip_id,
  s.trip_day_id,
  s.author_id,
  s.title,
  s.story,
  case
    when o.mine or s.location_precision = 'exact' then s.location
    when s.location_precision = 'city' then coalesce(
      city.location,
      -- No city within 50 km: a coarse ~50 km grid point instead.
      extensions.st_snaptogrid(s.location::extensions.geometry, 0.5)::extensions.geography
    )
    when s.location_precision = 'country' then country.label_point
  end as location,
  case
    when o.mine or s.location_precision = 'exact' then s.place_name
    when s.location_precision = 'city' then coalesce(city.name, country.name)
    when s.location_precision = 'country' then country.name
  end as place_name,
  case when o.mine or s.location_precision <> 'hidden' then s.country_code end as country_code,
  s.arrived_at,
  s.departed_at,
  s.location_precision,
  private.stricter(t.visibility, s.visibility) as visibility,
  case when o.mine then s.publish_after end as publish_after,
  s.created_at
from public.steps s
join public.trips t on t.id = s.trip_id
cross join lateral (select s.author_id = (select auth.uid()) as mine) o
-- Nearest city within 50 km (KNN on the GiST index), only when it's needed.
left join lateral (
  select p.name, p.location
  from private.places p
  where s.location_precision = 'city'
    and not o.mine
    and extensions.st_dwithin(p.location, s.location, 50000)
  order by p.location operator(extensions.<->) s.location
  limit 1
) city on true
left join private.countries country
  on country.code = s.country_code and s.location_precision in ('city', 'country') and not o.mine
where o.mine or private.can_see_step(s.id);

create or replace view public.shared_media with (security_barrier = true) as
select
  m.id,
  m.trip_id,
  m.step_id,
  m.owner_id,
  m.kind,
  m.bucket,
  m.object_key,
  m.mime_type,
  m.width,
  m.height,
  m.duration_s,
  m.taken_at,
  m.caption,
  m.external_url,
  private.stricter(t.visibility, m.visibility) as visibility,
  m.created_at
from public.media m
join public.trips t on t.id = m.trip_id
where m.owner_id = (select auth.uid())
  or (
    (
      private.outsider_sees(t.id, t.owner_id, m.owner_id, private.stricter(t.visibility, m.visibility))
      or private.member_sees(t.id, m.visibility)
    )
    and (m.step_id is null or private.can_see_step(m.step_id))
  );

-- Expenses stay 'private' by default, so members see only what the payer shares
-- (part B also shows split expenses to the people in the split).
create or replace view public.shared_expenses with (security_barrier = true) as
select
  e.id,
  e.trip_id,
  e.trip_day_id,
  e.step_id,
  e.payer_id,
  e.amount,
  e.currency,
  e.amount_home,
  e.home_currency,
  e.category,
  case
    when e.payer_id = (select auth.uid()) or private.stricter(t.visibility, e.visibility) = 'public'
      then e.note
  end as note,
  e.spent_at,
  private.stricter(t.visibility, e.visibility) as visibility,
  e.created_at
from public.expenses e
join public.trips t on t.id = e.trip_id
where e.payer_id = (select auth.uid())
  or (
    (
      private.outsider_sees(t.id, t.owner_id, e.payer_id, private.stricter(t.visibility, e.visibility))
      or private.member_sees(t.id, e.visibility)
    )
    and (e.step_id is null or private.can_see_step(e.step_id))
  );

-- Members upload to their group trips. A private account's photos never sit in media-public.
create or replace function public.photo_upload_bucket(p_trip_id uuid, p_step_id uuid default null)
returns public.media_bucket
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when not private.is_trip_contributor(p_trip_id) then null
    when not private.is_private_profile((select auth.uid()))
      and private.photo_should_be_public(p_trip_id, p_step_id, null) then 'public'
    else 'private'
  end::public.media_bucket;
$$;

create or replace function public.media_bucket_moves(p_limit integer default 50)
returns table (
  id uuid,
  kind public.media_kind,
  mime_type text,
  object_key text,
  from_bucket public.media_bucket,
  to_bucket public.media_bucket
)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.kind, m.mime_type, m.object_key, m.bucket, target.bucket
  from public.media m
  cross join lateral (
    select case
      when not private.is_private_profile(m.owner_id)
        and private.photo_should_be_public(m.trip_id, m.step_id, m.visibility) then 'public'
      else 'private'
    end::public.media_bucket as bucket
  ) target
  where m.owner_id = (select auth.uid())
    and m.kind = 'photo' -- videos never go public
    and m.object_key is not null
    and m.bucket <> target.bucket
  order by target.bucket = 'private' desc, m.created_at
  limit least(greatest(p_limit, 1), 100);
$$;

-- ── trip_members: read with RLS, change through the functions below ───

alter table public.trip_members enable row level security;

-- Your own rows; the roster for members; invitations and requests for managers.
create policy "Members see the roster, managers also see invites and requests"
  on public.trip_members for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or (status = 'joined' and private.is_trip_member(trip_id))
    or private.is_trip_manager(trip_id)
  );

-- No insert/update/delete policies: membership changes only through the functions below.

/** Locks the trip (so concurrent joins can't overfill it) and checks there's room. */
create function private.lock_trip_with_room(p_trip uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.trips t where t.id = p_trip for no key update;
  if (
    select count(*) from public.trip_members m where m.trip_id = p_trip and m.status = 'joined'
  ) >= 50 then
    raise exception 'trip_full' using errcode = '23514';
  end if;
end;
$$;

/** Makes p_user a joined member with the first free map color. Call lock_trip_with_room first. */
create function private.join_member(p_trip uuid, p_user uuid, p_role public.trip_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  free_color smallint;
begin
  select coalesce(min(c), 0)::smallint into free_color
  from generate_series(0, 11) c
  where c not in (
    select m.color from public.trip_members m
    where m.trip_id = p_trip and m.status = 'joined' and m.user_id <> p_user
  );

  insert into public.trip_members (trip_id, user_id, role, status, color, joined_at)
  values (p_trip, p_user, p_role, 'joined', free_color, now())
  on conflict (trip_id, user_id) do update
    set role = excluded.role, status = 'joined', color = excluded.color, joined_at = now();
end;
$$;

/** The current user's membership row, locked. */
create function private.my_membership(p_trip uuid)
returns public.trip_members
language sql
security definer
set search_path = ''
as $$
  select m.* from public.trip_members m
  where m.trip_id = p_trip and m.user_id = (select auth.uid())
  for update;
$$;

create function private.require_signed_in()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  return auth.uid();
end;
$$;

/**
 * Owner or co-organizer invites someone (found by username search). Returns 'invited', or
 * 'joined' when that person had already asked to join (the invite approves the request).
 * Only the owner invites co-organizers.
 */
create function public.invite_to_trip(
  p_trip_id uuid,
  p_user_id uuid,
  p_role public.trip_role default 'member'
)
returns public.member_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_signed_in();
  current_status public.member_status;
begin
  if not private.is_trip_manager(p_trip_id)
    or p_role = 'owner'
    or (p_role = 'co_organizer' and not private.is_trip_owner(p_trip_id)) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if p_user_id = uid then
    raise exception 'already_member' using errcode = '23514';
  end if;

  select m.status into current_status from public.trip_members m
  where m.trip_id = p_trip_id and m.user_id = p_user_id
  for update;

  if current_status = 'joined' then
    raise exception 'already_member' using errcode = '23514';
  elsif current_status = 'requested' then
    perform private.lock_trip_with_room(p_trip_id);
    perform private.join_member(p_trip_id, p_user_id, p_role);
    return 'joined';
  end if;

  insert into public.trip_members (trip_id, user_id, role, status, invited_by)
  values (p_trip_id, p_user_id, p_role, 'invited', uid)
  on conflict (trip_id, user_id) do update
    set role = excluded.role, status = 'invited', invited_by = excluded.invited_by;
  return 'invited';
end;
$$;

/** Accept (true) or decline (false) an invitation to a trip. */
create function public.respond_to_trip_invitation(p_trip_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_signed_in();
  me public.trip_members;
begin
  me := private.my_membership(p_trip_id);
  if me.status is distinct from 'invited' then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  if p_accept then
    perform private.lock_trip_with_room(p_trip_id);
    perform private.join_member(p_trip_id, uid, me.role);
  else
    delete from public.trip_members m where m.trip_id = p_trip_id and m.user_id = uid;
  end if;
end;
$$;

/**
 * Ask to join an open trip you can see. Returns 'requested', or 'joined' when you were
 * already invited (asking accepts the invitation).
 */
create function public.request_to_join_trip(p_trip_id uuid)
returns public.member_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_signed_in();
  me public.trip_members;
begin
  me := private.my_membership(p_trip_id);
  if me.status = 'joined' then
    raise exception 'already_member' using errcode = '23514';
  elsif me.status = 'requested' then
    return 'requested';
  elsif me.status = 'invited' then
    perform private.lock_trip_with_room(p_trip_id);
    perform private.join_member(p_trip_id, uid, me.role);
    return 'joined';
  end if;

  if not exists (
    select 1 from public.trips t
    where t.id = p_trip_id
      and t.allow_join_requests
      and private.can_see(t.owner_id, t.id, t.visibility)
  ) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  insert into public.trip_members (trip_id, user_id, role, status)
  values (p_trip_id, uid, 'member', 'requested')
  on conflict (trip_id, user_id) do update
    set role = 'member', status = 'requested', invited_by = null;
  return 'requested';
end;
$$;

/** Owner or co-organizer approves (true) or declines (false) a join request. */
create function public.respond_to_join_request(p_trip_id uuid, p_user_id uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_signed_in();
  if not private.is_trip_manager(p_trip_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  perform 1 from public.trip_members m
  where m.trip_id = p_trip_id and m.user_id = p_user_id and m.status = 'requested'
  for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  if p_approve then
    perform private.lock_trip_with_room(p_trip_id);
    perform private.join_member(p_trip_id, p_user_id, 'member');
  else
    delete from public.trip_members m where m.trip_id = p_trip_id and m.user_id = p_user_id;
  end if;
end;
$$;

/** Change a member's role. Only the owner promotes or demotes co-organizers. */
create function public.set_trip_member_role(
  p_trip_id uuid,
  p_user_id uuid,
  p_role public.trip_role
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_role public.trip_role;
begin
  perform private.require_signed_in();
  select m.role into target_role from public.trip_members m
  where m.trip_id = p_trip_id and m.user_id = p_user_id and m.status in ('joined', 'invited')
  for update;

  if target_role is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if not private.is_trip_manager(p_trip_id)
    or target_role = 'owner'
    or p_role = 'owner'
    or ('co_organizer' in (target_role, p_role) and not private.is_trip_owner(p_trip_id)) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  update public.trip_members m set role = p_role
  where m.trip_id = p_trip_id and m.user_id = p_user_id;
end;
$$;

/** Remove a member, or cancel an invitation. Co-organizers can't remove each other. */
create function public.remove_trip_member(p_trip_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_signed_in();
  target_role public.trip_role;
begin
  select m.role into target_role from public.trip_members m
  where m.trip_id = p_trip_id and m.user_id = p_user_id
  for update;

  if target_role is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  if p_user_id = uid
    or not private.is_trip_manager(p_trip_id)
    or target_role = 'owner'
    or (target_role = 'co_organizer' and not private.is_trip_owner(p_trip_id)) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  delete from public.trip_members m where m.trip_id = p_trip_id and m.user_id = p_user_id;
end;
$$;

/**
 * Leave a trip (your steps stay, the group no longer sees new ones), or withdraw your own
 * request. The owner can't leave their trip.
 */
create function public.leave_trip(p_trip_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_signed_in();
  me public.trip_members;
begin
  me := private.my_membership(p_trip_id);
  if me.role = 'owner' then
    raise exception 'owner_cannot_leave' using errcode = '23514';
  elsif me.status = 'joined' then
    update public.trip_members m set status = 'left'
    where m.trip_id = p_trip_id and m.user_id = uid;
  elsif me.status in ('invited', 'requested') then
    delete from public.trip_members m where m.trip_id = p_trip_id and m.user_id = uid;
  end if;
end;
$$;

-- ── Invite links and QR codes ─────────────────────────────────────────

-- The database sets who made a link and its counters; the app picks role, expiry and max uses.
create function private.trip_invites_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.created_by := auth.uid();
  new.created_at := now();
  new.use_count := 0;
  new.revoked_at := null;
  return new;
end;
$$;

create trigger trip_invites_before_insert
  before insert on public.trip_invites
  for each row execute function private.trip_invites_before_insert();

-- Revoking is final.
create function private.trip_invites_before_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.revoked_at := coalesce(old.revoked_at, case when new.revoked_at is not null then now() end);
  return new;
end;
$$;

create trigger trip_invites_before_update
  before update of revoked_at on public.trip_invites
  for each row execute function private.trip_invites_before_update();

alter table public.trip_invites enable row level security;

create policy "Managers can read the trip's invite links"
  on public.trip_invites for select
  to authenticated
  using (private.is_trip_manager(trip_id));

create policy "Managers can create invite links"
  on public.trip_invites for insert
  to authenticated
  with check (private.is_trip_manager(trip_id));

create policy "Managers can revoke invite links"
  on public.trip_invites for update
  to authenticated
  using (private.is_trip_manager(trip_id))
  with check (private.is_trip_manager(trip_id));

revoke insert, update on public.trip_invites from authenticated, anon;
grant insert (trip_id, role, expires_at, max_uses) on public.trip_invites to authenticated;
grant update (revoked_at) on public.trip_invites to authenticated;

/** What the join screen shows for a link or QR code. Empty for an unknown token. */
create function public.invite_preview(p_token text)
returns table (
  trip_id uuid,
  title text,
  start_date date,
  end_date date,
  owner_name text,
  owner_username text,
  owner_avatar_url text,
  member_count bigint,
  role public.trip_role,
  state text -- 'valid' | 'expired' | 'revoked' | 'used_up' | 'joined'
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    t.id,
    t.title,
    t.start_date,
    t.end_date,
    p.display_name,
    p.username::text,
    p.avatar_url,
    (select count(*) from public.trip_members m where m.trip_id = t.id and m.status = 'joined'),
    i.role,
    case
      when exists (
        select 1 from public.trip_members m
        where m.trip_id = t.id and m.user_id = (select auth.uid()) and m.status = 'joined'
      ) then 'joined'
      when i.revoked_at is not null then 'revoked'
      when i.expires_at <= now() then 'expired'
      when i.max_uses is not null and i.use_count >= i.max_uses then 'used_up'
      else 'valid'
    end
  from public.trip_invites i
  join public.trips t on t.id = i.trip_id
  join public.profiles p on p.id = t.owner_id
  where i.token = p_token and (select auth.uid()) is not null;
$$;

/** Join with a link or QR code. Returns the trip id (also when you're already a member). */
create function public.join_trip_with_invite(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_signed_in();
  invite public.trip_invites;
  me public.trip_members;
begin
  -- Locked, so concurrent joins can't go past max_uses.
  select i.* into invite from public.trip_invites i where i.token = p_token for update;
  if invite.id is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  me := private.my_membership(invite.trip_id);
  if me.status = 'joined' then
    return invite.trip_id;
  end if;

  if invite.revoked_at is not null then
    raise exception 'revoked' using errcode = '22023';
  elsif invite.expires_at <= now() then
    raise exception 'expired' using errcode = '22023';
  elsif invite.max_uses is not null and invite.use_count >= invite.max_uses then
    raise exception 'used_up' using errcode = '22023';
  end if;

  perform private.lock_trip_with_room(invite.trip_id);
  -- A personal invitation keeps the role it was sent with.
  perform private.join_member(
    invite.trip_id,
    uid,
    case when me.status = 'invited' then me.role else invite.role end
  );
  update public.trip_invites i set use_count = i.use_count + 1 where i.id = invite.id;
  return invite.trip_id;
end;
$$;

-- ── Grants ────────────────────────────────────────────────────────────

revoke execute on function
  private.trip_role(uuid),
  private.is_trip_member(uuid),
  private.is_trip_contributor(uuid),
  private.is_trip_manager(uuid),
  private.member_sees(uuid, public.visibility),
  private.author_open(uuid, uuid),
  private.outsider_sees(uuid, uuid, uuid, public.visibility),
  private.lock_trip_with_room(uuid),
  private.join_member(uuid, uuid, public.trip_role),
  private.my_membership(uuid),
  private.require_signed_in(),
  public.invite_to_trip(uuid, uuid, public.trip_role),
  public.respond_to_trip_invitation(uuid, boolean),
  public.request_to_join_trip(uuid),
  public.respond_to_join_request(uuid, uuid, boolean),
  public.set_trip_member_role(uuid, uuid, public.trip_role),
  public.remove_trip_member(uuid, uuid),
  public.leave_trip(uuid),
  public.invite_preview(text),
  public.join_trip_with_invite(text)
from public, anon;

-- Policies and views call these as the signed-in user.
grant execute on function
  private.trip_role(uuid),
  private.is_trip_member(uuid),
  private.is_trip_contributor(uuid),
  private.is_trip_manager(uuid),
  private.member_sees(uuid, public.visibility),
  private.author_open(uuid, uuid),
  private.outsider_sees(uuid, uuid, uuid, public.visibility),
  public.invite_to_trip(uuid, uuid, public.trip_role),
  public.respond_to_trip_invitation(uuid, boolean),
  public.request_to_join_trip(uuid),
  public.respond_to_join_request(uuid, uuid, boolean),
  public.set_trip_member_role(uuid, uuid, public.trip_role),
  public.remove_trip_member(uuid, uuid),
  public.leave_trip(uuid),
  public.invite_preview(text),
  public.join_trip_with_invite(text)
to authenticated;
