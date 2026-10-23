-- P-3.2: the feed, likes, comments with replies, bookmarks, report and block.
-- Everything hangs off steps and reads through can_see_step, so visibility, private accounts,
-- delayed sharing and hidden zones apply to likes and comments exactly as to the step itself.
-- Blocking works both ways: neither side sees the other's trips, steps, comments or likes,
-- and the block ends any follows between them.

-- ── Tables (before the helpers, which read them) ──────────────────────

create table public.blocks (
  blocker_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

-- "Who blocked me" lookups (the primary key covers "whom did I block").
create index blocks_blocked_idx on public.blocks (blocked_id, blocker_id);

create table public.likes (
  step_id uuid not null references public.steps (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (step_id, user_id)
);

create index likes_user_idx on public.likes (user_id, created_at desc);

-- One level of replies: a reply to a reply is attached to the thread's first comment.
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  step_id uuid not null references public.steps (id) on delete cascade,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  parent_id uuid references public.comments (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  edited_at timestamptz
);

create index comments_step_created_idx on public.comments (step_id, created_at, id);
create index comments_parent_idx on public.comments (parent_id);
create index comments_author_idx on public.comments (author_id);

create table public.bookmarks (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  step_id uuid not null references public.steps (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, step_id)
);

create index bookmarks_step_idx on public.bookmarks (step_id);

create type public.report_reason as enum ('spam', 'harassment', 'inappropriate', 'privacy', 'other');

-- Read by moderators with the service role; reporters only see their own reports.
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  step_id uuid references public.steps (id) on delete set null,
  comment_id uuid references public.comments (id) on delete set null,
  -- Filled from the step or comment when the app doesn't send it.
  reported_user_id uuid references public.profiles (id) on delete set null,
  reason public.report_reason not null,
  details text check (char_length(details) <= 1000),
  created_at timestamptz not null default now(),
  check (num_nonnulls(step_id, comment_id, reported_user_id) >= 1)
);

create index reports_created_idx on public.reports (created_at desc);
create index reports_reporter_idx on public.reports (reporter_id);

-- Feed pages: newest steps of the people and trips I follow.
create index steps_author_created_idx on public.steps (author_id, created_at desc, id desc);
create index steps_trip_created_idx on public.steps (trip_id, created_at desc, id desc);

-- ── Helpers ───────────────────────────────────────────────────────────

/** Has the current user blocked p_other, or p_other blocked them? */
create function private.is_blocked_with(p_other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.blocks b
    where (b.blocker_id = (select auth.uid()) and b.blocked_id = p_other)
       or (b.blocker_id = p_other and b.blocked_id = (select auth.uid()))
  );
$$;

/** I may see the step, and its author and I haven't blocked each other. */
create function private.can_interact(p_step uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.can_see_step(p_step)
    and not exists (
      select 1 from public.steps s
      where s.id = p_step and private.is_blocked_with(s.author_id)
    );
$$;

create function private.is_step_author(p_step uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.steps s where s.id = p_step and s.author_id = (select auth.uid())
  );
$$;

-- Same signature as T-3.1, plus blocks: a blocked pair never sees each other's content.
create or replace function private.can_see(p_owner uuid, p_trip uuid, p_visibility public.visibility)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null and (
    p_owner = (select auth.uid())
    or (not private.is_blocked_with(p_owner) and (
      (p_visibility = 'public' and (
        not private.is_private_profile(p_owner)
        or private.is_follower(p_owner)
        or private.follows_trip(p_trip)
      ))
      or (p_visibility = 'followers' and (
        private.is_follower(p_owner) or private.follows_trip(p_trip)
      ))
      or (p_visibility = 'selected' and exists (
        select 1 from public.trip_viewers v
        where v.trip_id = p_trip and v.user_id = (select auth.uid())
      ))
    ))
  );
$$;

-- Same for a group member's content seen from outside the group (fellow members still see it).
create or replace function private.author_open(p_author uuid, p_trip_owner uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not private.is_blocked_with(p_author) and (
    p_author = p_trip_owner
    or not private.is_private_profile(p_author)
    or private.is_follower(p_author)
  );
$$;

-- ── Blocks ────────────────────────────────────────────────────────────

-- A block ends every follow between the two, in both directions, people and trips.
create function private.blocks_after_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.follows_users f
  where (f.follower_id = new.blocker_id and f.followee_id = new.blocked_id)
     or (f.follower_id = new.blocked_id and f.followee_id = new.blocker_id);
  delete from public.follows_trips f
  using public.trips t
  where t.id = f.trip_id
    and ((f.user_id = new.blocker_id and t.owner_id = new.blocked_id)
      or (f.user_id = new.blocked_id and t.owner_id = new.blocker_id));
  return null;
end;
$$;

create trigger blocks_after_insert
  after insert on public.blocks
  for each row execute function private.blocks_after_insert();

alter table public.blocks enable row level security;

-- The blocked person is never told.
create policy "Users see whom they blocked"
  on public.blocks for select
  to authenticated
  using (blocker_id = (select auth.uid()));

create policy "Users block others"
  on public.blocks for insert
  to authenticated
  with check (blocker_id = (select auth.uid()));

create policy "Users unblock"
  on public.blocks for delete
  to authenticated
  using (blocker_id = (select auth.uid()));

revoke insert, update on public.blocks from authenticated, anon;
grant insert (blocked_id) on public.blocks to authenticated;

-- Neither side can follow the other (or their trips) again while the block lasts.
create policy "Nobody follows across a block"
  on public.follows_users as restrictive for insert
  to authenticated
  with check (not private.is_blocked_with(followee_id));

create policy "Nobody follows a trip across a block"
  on public.follows_trips as restrictive for insert
  to authenticated
  with check (not exists (
    select 1 from public.trips t
    where t.id = trip_id and private.is_blocked_with(t.owner_id)
  ));

-- ── Likes ─────────────────────────────────────────────────────────────

create function private.likes_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.created_at := now();
  return new;
end;
$$;

create trigger likes_before_insert
  before insert on public.likes
  for each row execute function private.likes_before_insert();

alter table public.likes enable row level security;

create policy "Likes are visible with the step, except from blocked people"
  on public.likes for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or (private.can_see_step(step_id) and not private.is_blocked_with(user_id))
  );

create policy "Users like steps they can see"
  on public.likes for insert
  to authenticated
  with check (user_id = (select auth.uid()) and private.can_interact(step_id));

create policy "Users take back their likes"
  on public.likes for delete
  to authenticated
  using (user_id = (select auth.uid()));

revoke insert, update on public.likes from authenticated, anon;
grant insert (step_id) on public.likes to authenticated;

-- ── Comments ──────────────────────────────────────────────────────────

create function private.comments_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  parent record;
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.edited_at := null;
    if new.parent_id is not null then
      select c.id, c.step_id, c.parent_id into parent from public.comments c where c.id = new.parent_id;
      if not found or parent.step_id <> new.step_id then
        raise exception 'Replies must be on the same step' using errcode = '23514';
      end if;
      new.parent_id := coalesce(parent.parent_id, parent.id);
    end if;
  elsif new.body is distinct from old.body then
    new.edited_at := now();
  end if;
  return new;
end;
$$;

create trigger comments_before_write
  before insert or update on public.comments
  for each row execute function private.comments_before_write();

alter table public.comments enable row level security;

create policy "Comments are visible with the step, except from blocked people"
  on public.comments for select
  to authenticated
  using (private.can_see_step(step_id) and not private.is_blocked_with(author_id));

create policy "Users comment as themselves on steps they can see"
  on public.comments for insert
  to authenticated
  with check (author_id = (select auth.uid()) and private.can_interact(step_id));

create policy "Authors edit their comments"
  on public.comments for update
  to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()));

-- The step's author moderates comments on their own step.
create policy "Authors and the step's author delete comments"
  on public.comments for delete
  to authenticated
  using (author_id = (select auth.uid()) or private.is_step_author(step_id));

revoke insert, update on public.comments from authenticated, anon;
grant insert (step_id, parent_id, body) on public.comments to authenticated;
grant update (body) on public.comments to authenticated;

-- ── Bookmarks ─────────────────────────────────────────────────────────

alter table public.bookmarks enable row level security;

create policy "Users see their bookmarks"
  on public.bookmarks for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "Users bookmark steps they can see"
  on public.bookmarks for insert
  to authenticated
  with check (user_id = (select auth.uid()) and private.can_see_step(step_id));

create policy "Users remove their bookmarks"
  on public.bookmarks for delete
  to authenticated
  using (user_id = (select auth.uid()));

revoke insert, update on public.bookmarks from authenticated, anon;
grant insert (step_id) on public.bookmarks to authenticated;

-- ── Reports ───────────────────────────────────────────────────────────

create function private.reports_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.created_at := now();
  if new.reported_user_id is null and new.comment_id is not null then
    select c.author_id into new.reported_user_id from public.comments c where c.id = new.comment_id;
  end if;
  if new.reported_user_id is null and new.step_id is not null then
    select s.author_id into new.reported_user_id from public.steps s where s.id = new.step_id;
  end if;
  if new.reported_user_id = new.reporter_id then
    raise exception 'You can''t report yourself' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger reports_before_insert
  before insert on public.reports
  for each row execute function private.reports_before_insert();

alter table public.reports enable row level security;

create policy "Reporters see their reports"
  on public.reports for select
  to authenticated
  using (reporter_id = (select auth.uid()));

create policy "Users report as themselves"
  on public.reports for insert
  to authenticated
  with check (reporter_id = (select auth.uid()));

revoke insert, update on public.reports from authenticated, anon;
grant insert (step_id, comment_id, reported_user_id, reason, details) on public.reports to authenticated;

-- ── Feed ──────────────────────────────────────────────────────────────

/**
 * One page of the feed, newest first: steps of the people and trips I follow (or, with
 * p_saved, the steps I bookmarked). Rows come from shared_steps, so places are blurred and
 * hidden zones and delayed steps stay out. Keyset paging: pass the last row's created_at and id.
 */
create function public.feed_page(
  p_saved boolean default false,
  p_before timestamptz default null,
  p_before_id uuid default null,
  p_limit integer default 20
)
returns table (
  id uuid,
  trip_id uuid,
  trip_title text,
  author_id uuid,
  author_username text,
  author_display_name text,
  author_avatar_url text,
  author_is_private boolean,
  title text,
  story text,
  place_name text,
  country_code text,
  arrived_at timestamptz,
  created_at timestamptz,
  photos jsonb,
  like_count bigint,
  comment_count bigint,
  liked boolean,
  bookmarked boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  -- Pick the page on the base table first (index scans), then read each row through the view.
  with page as (
    select st.id, st.created_at
    from public.steps st
    where (select auth.uid()) is not null
      and (p_before is null or st.created_at < p_before
        or (st.created_at = p_before and st.id < p_before_id))
      and case
        when p_saved then exists (
          select 1 from public.bookmarks b
          where b.user_id = (select auth.uid()) and b.step_id = st.id
        )
        else st.author_id <> (select auth.uid()) and (
          st.author_id in (
            select f.followee_id from public.follows_users f
            where f.follower_id = (select auth.uid()) and f.status = 'accepted'
          )
          or st.trip_id in (
            select f.trip_id from public.follows_trips f
            where f.user_id = (select auth.uid()) and f.status = 'accepted'
          )
        )
      end
      and not private.is_blocked_with(st.author_id)
      and private.can_see_step(st.id)
    order by st.created_at desc, st.id desc
    limit least(greatest(coalesce(p_limit, 20), 1), 50)
  )
  select
    s.id,
    s.trip_id,
    t.title,
    s.author_id,
    p.username,
    p.display_name,
    p.avatar_url,
    p.is_private,
    s.title,
    s.story,
    s.place_name,
    s.country_code,
    s.arrived_at,
    s.created_at,
    photos.items,
    (select count(*) from public.likes l where l.step_id = s.id),
    (select count(*) from public.comments c where c.step_id = s.id),
    exists (select 1 from public.likes l where l.step_id = s.id and l.user_id = (select auth.uid())),
    exists (
      select 1 from public.bookmarks b where b.step_id = s.id and b.user_id = (select auth.uid())
    )
  from page
  join public.shared_steps s on s.id = page.id
  join public.trips t on t.id = s.trip_id
  join public.profiles p on p.id = s.author_id
  -- Up to four photos I may see, for the card.
  cross join lateral (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id, 'object_key', m.object_key, 'width', m.width, 'height', m.height
    ) order by m.taken_at nulls last, m.created_at), '[]'::jsonb) as items
    from (
      select sm.id, sm.object_key, sm.width, sm.height, sm.taken_at, sm.created_at
      from public.shared_media sm
      where sm.step_id = s.id and sm.kind = 'photo' and sm.object_key is not null
      order by sm.taken_at nulls last, sm.created_at
      limit 4
    ) m
  ) photos
  order by page.created_at desc, page.id desc;
$$;

-- ── Realtime ──────────────────────────────────────────────────────────

-- A new step pings each follower's private feed channel with its id only; the app then
-- refetches through feed_page, which applies every privacy rule. Steps that are private,
-- for selected people, delayed or inside a hidden zone send nothing.
create function private.steps_signal_followers()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  trip record;
  recipient uuid;
begin
  select t.owner_id, t.visibility into trip from public.trips t where t.id = new.trip_id;
  if not found
    or private.stricter(trip.visibility, new.visibility) in ('private', 'selected')
    or (new.publish_after is not null and new.publish_after > now())
    or private.in_hidden_zone(new.author_id, new.location)
  then
    return null;
  end if;

  for recipient in
    select f.follower_id from public.follows_users f
    where f.followee_id = new.author_id and f.status = 'accepted'
    union
    select f.user_id from public.follows_trips f
    where f.trip_id = new.trip_id and f.status = 'accepted'
  loop
    if recipient <> new.author_id and not exists (
      select 1 from public.blocks b
      where (b.blocker_id = recipient and b.blocked_id = new.author_id)
         or (b.blocker_id = new.author_id and b.blocked_id = recipient)
    ) then
      perform realtime.send(
        jsonb_build_object('step_id', new.id),
        'new_step',
        'feed:' || recipient::text,
        true
      );
    end if;
  end loop;
  return null;
exception when others then
  -- A missed live update must never stop a step from saving.
  raise warning 'feed signal failed: %', sqlerrm;
  return null;
end;
$$;

create trigger steps_signal_followers
  after insert on public.steps
  for each row execute function private.steps_signal_followers();

create policy "Users receive their own feed signals"
  on realtime.messages for select
  to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and (select realtime.topic()) = 'feed:' || (select auth.uid())::text
  );

-- postgres_changes applies the comment policies above per subscriber.
alter publication supabase_realtime add table public.comments;

-- ── Grants ────────────────────────────────────────────────────────────

revoke execute on function
  private.is_blocked_with(uuid),
  private.can_interact(uuid),
  private.is_step_author(uuid),
  public.feed_page(boolean, timestamptz, uuid, integer)
from public, anon;

grant execute on function
  private.is_blocked_with(uuid),
  private.can_interact(uuid),
  private.is_step_author(uuid),
  public.feed_page(boolean, timestamptz, uuid, integer)
to authenticated;
