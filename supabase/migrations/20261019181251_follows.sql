-- T-3.1: follow people (pending/accepted for private accounts) and single trips.
-- Plugs into the T-2.2 privacy rules: 'followers' content opens to accepted followers, and a
-- trip follower sees 'followers' content of that trip only. A private account's 'public'
-- content is shown only to its followers (and that trip's followers), like Instagram.

create type public.follow_status as enum ('pending', 'accepted');

-- Private accounts approve every follower.
alter table public.profiles add column is_private boolean not null default false;

-- ── Helpers ───────────────────────────────────────────────────────────

create function private.is_private_profile(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p.is_private from public.profiles p where p.id = p_user), false);
$$;

-- ── Tables (before the helpers, which read them) ──────────────────────

create table public.follows_users (
  follower_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  followee_id uuid not null references public.profiles (id) on delete cascade,
  -- Set by the trigger below, never by the app.
  status public.follow_status not null default 'pending',
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);

-- Followers / following lists and request inboxes, newest first.
create index follows_users_followee_idx on public.follows_users (followee_id, status, created_at desc);
create index follows_users_follower_idx on public.follows_users (follower_id, status, created_at desc);

create table public.follows_trips (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  trip_id uuid not null references public.trips (id) on delete cascade,
  status public.follow_status not null default 'pending',
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (user_id, trip_id)
);

create index follows_trips_trip_idx on public.follows_trips (trip_id, status, created_at desc);
create index follows_trips_user_idx on public.follows_trips (user_id, status, created_at desc);

-- ── Follow-aware privacy helpers ──────────────────────────────────────

-- Replaces the T-2.2 placeholder: does the current user follow p_owner (accepted)?
create or replace function private.is_follower(p_owner uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.follows_users f
    where f.follower_id = (select auth.uid())
      and f.followee_id = p_owner
      and f.status = 'accepted'
  );
$$;

-- Does the current user follow this one trip (accepted)?
create function private.follows_trip(p_trip uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.follows_trips f
    where f.user_id = (select auth.uid())
      and f.trip_id = p_trip
      and f.status = 'accepted'
  );
$$;

-- Same signature as T-2.2, so every policy and view using it picks up follows.
create or replace function private.can_see(p_owner uuid, p_trip uuid, p_visibility public.visibility)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null and (
    p_owner = (select auth.uid())
    or (p_visibility = 'public' and (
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
  );
$$;

-- A private account's photos never sit in media-public (strangers can't see them).
create or replace function private.photo_should_be_public(
  p_trip uuid,
  p_step uuid,
  p_visibility public.visibility
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select t.visibility = 'public'
      and not private.is_private_profile(t.owner_id)
      and coalesce(p_visibility, 'public') = 'public'
      and (p_step is null or exists (
        select 1 from public.steps s
        where s.id = p_step
          and s.trip_id = p_trip
          and coalesce(s.visibility, 'public') = 'public'
          and (s.publish_after is null or s.publish_after <= now())
          and not private.in_hidden_zone(s.author_id, s.location)
      ))
    from public.trips t
    where t.id = p_trip
  ), false);
$$;

-- Who someone follows and is followed by: visible for public accounts, to the account itself
-- and to its accepted followers.
create function private.can_see_connections(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_user = (select auth.uid())
    or not private.is_private_profile(p_user)
    or private.is_follower(p_user);
$$;

-- ── Following people ──────────────────────────────────────────────────

-- Public accounts accept right away; private ones get a request.
create function private.follows_users_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if private.is_private_profile(new.followee_id) then
    new.status := 'pending';
    new.accepted_at := null;
  else
    new.status := 'accepted';
    new.accepted_at := now();
  end if;
  new.created_at := now();
  return new;
end;
$$;

create trigger follows_users_before_insert
  before insert on public.follows_users
  for each row execute function private.follows_users_before_insert();

-- The only change allowed is approving a request.
create function private.follow_before_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status <> 'pending' or new.status <> 'accepted' then
    raise exception 'Only a pending follow can be approved' using errcode = '23514';
  end if;
  new.accepted_at := now();
  return new;
end;
$$;

create trigger follows_users_before_update
  before update on public.follows_users
  for each row execute function private.follow_before_update();

alter table public.follows_users enable row level security;

create policy "Follows are visible to both sides and, for open accounts, to everyone"
  on public.follows_users for select
  to authenticated
  using (
    follower_id = (select auth.uid())
    or followee_id = (select auth.uid())
    or (
      status = 'accepted'
      and private.can_see_connections(follower_id)
      and private.can_see_connections(followee_id)
    )
  );

create policy "Users can follow others"
  on public.follows_users for insert
  to authenticated
  with check (follower_id = (select auth.uid()));

create policy "The followed person approves requests"
  on public.follows_users for update
  to authenticated
  using (followee_id = (select auth.uid()))
  with check (followee_id = (select auth.uid()));

-- Unfollow / cancel a request (follower), remove a follower / decline (followee).
create policy "Either side can end a follow"
  on public.follows_users for delete
  to authenticated
  using (follower_id = (select auth.uid()) or followee_id = (select auth.uid()));

-- Only the status column can change (and the trigger allows only pending → accepted).
revoke update on public.follows_users from authenticated, anon;
grant update (status) on public.follows_users to authenticated;

-- Making an account public accepts its waiting requests.
create function private.accept_requests_when_public()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.follows_users
  set status = 'accepted'
  where followee_id = new.id and status = 'pending';
  return new;
end;
$$;

create trigger profiles_accept_requests_when_public
  after update of is_private on public.profiles
  for each row
  when (old.is_private and not new.is_private)
  execute function private.accept_requests_when_public();

-- ── Following one trip ────────────────────────────────────────────────

-- Public trips of open accounts accept right away. Followers-only trips (and trips of private
-- accounts) need the owner's approval. Private and selected trips can't be followed.
create function private.follows_trips_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  trip record;
begin
  select t.owner_id, t.visibility into trip from public.trips t where t.id = new.trip_id;
  if not found or trip.visibility in ('private', 'selected') then
    raise exception 'This trip can''t be followed' using errcode = '42501';
  end if;
  if trip.owner_id = new.user_id then
    raise exception 'You can''t follow your own trip' using errcode = '23514';
  end if;
  if trip.visibility = 'public' and not private.is_private_profile(trip.owner_id) then
    new.status := 'accepted';
    new.accepted_at := now();
  else
    new.status := 'pending';
    new.accepted_at := null;
  end if;
  new.created_at := now();
  return new;
end;
$$;

create trigger follows_trips_before_insert
  before insert on public.follows_trips
  for each row execute function private.follows_trips_before_insert();

create trigger follows_trips_before_update
  before update on public.follows_trips
  for each row execute function private.follow_before_update();

alter table public.follows_trips enable row level security;

create policy "Trip follows are visible to the follower and the trip owner"
  on public.follows_trips for select
  to authenticated
  using (user_id = (select auth.uid()) or private.is_trip_owner(trip_id));

create policy "Users can follow trips"
  on public.follows_trips for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy "Trip owners approve trip follow requests"
  on public.follows_trips for update
  to authenticated
  using (private.is_trip_owner(trip_id))
  with check (private.is_trip_owner(trip_id));

create policy "The follower or the trip owner can end a trip follow"
  on public.follows_trips for delete
  to authenticated
  using (user_id = (select auth.uid()) or private.is_trip_owner(trip_id));

revoke update on public.follows_trips from authenticated, anon;
grant update (status) on public.follows_trips to authenticated;

-- ── Counts ────────────────────────────────────────────────────────────

/** Accepted followers and following for any account; open requests only for yourself. */
create function public.follow_counts(p_user_id uuid)
returns table (followers bigint, following bigint, requests bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select count(*) from public.follows_users f
     where f.followee_id = p_user_id and f.status = 'accepted'),
    (select count(*) from public.follows_users f
     where f.follower_id = p_user_id and f.status = 'accepted'),
    case when p_user_id = (select auth.uid()) then
      (select count(*) from public.follows_users f
       where f.followee_id = p_user_id and f.status = 'pending')
    end;
$$;

revoke execute on function
  private.is_private_profile(uuid),
  private.is_follower(uuid),
  private.follows_trip(uuid),
  private.can_see_connections(uuid),
  public.follow_counts(uuid)
from public, anon;
grant execute on function
  private.is_private_profile(uuid),
  private.is_follower(uuid),
  private.follows_trip(uuid),
  private.can_see_connections(uuid),
  public.follow_counts(uuid)
to authenticated;
