-- T-2.2: location privacy, enforced in the database (CLAUDE.md rule 3).
--
-- The base tables (steps, media, expenses) stay owner-only: RLS can hide rows but can't blur a
-- column. Everyone reads through the shared_* views below instead. They return your own rows
-- exactly, and other people's rows only when visibility, publish_after and hidden zones allow,
-- with the location blurred to the step's location_precision.

-- ── Privacy settings ──────────────────────────────────────────────────

-- Separate from profiles, which every signed-in user can read.
create table public.privacy_settings (
  user_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  -- Applied by the app to new steps.
  default_location_precision public.location_precision not null default 'exact',
  -- New steps get publish_after = arrival + this delay.
  share_delay_hours smallint not null default 0 check (share_delay_hours between 0 and 168),
  updated_at timestamptz not null default now()
);

create trigger privacy_settings_set_updated_at
  before update on public.privacy_settings
  for each row execute function private.set_updated_at();

alter table public.privacy_settings enable row level security;

create policy "Users can read their privacy settings"
  on public.privacy_settings for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "Users can create their privacy settings"
  on public.privacy_settings for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy "Users can update their privacy settings"
  on public.privacy_settings for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ── Hidden zones ──────────────────────────────────────────────────────

-- Places like home or work. A step inside one is never shown to anyone else, whatever its
-- visibility. Checked when reading, so a new zone also hides older steps.
create table public.hidden_zones (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  center extensions.geography(Point, 4326) not null,
  radius_m integer not null check (radius_m between 100 and 5000),
  created_at timestamptz not null default now()
);

create index hidden_zones_center_idx on public.hidden_zones using gist (center);
create index hidden_zones_owner_id_idx on public.hidden_zones (owner_id);

alter table public.hidden_zones enable row level security;

create policy "Owners can read their hidden zones"
  on public.hidden_zones for select
  to authenticated
  using (owner_id = (select auth.uid()));

create policy "Owners can add hidden zones"
  on public.hidden_zones for insert
  to authenticated
  with check (owner_id = (select auth.uid()));

create policy "Owners can update their hidden zones"
  on public.hidden_zones for update
  to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "Owners can delete their hidden zones"
  on public.hidden_zones for delete
  to authenticated
  using (owner_id = (select auth.uid()));

-- ── Selected viewers ──────────────────────────────────────────────────

-- The people who see a trip's 'selected' content. The app gets a picker with user search in V3.
create table public.trip_viewers (
  trip_id uuid not null references public.trips (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);

create index trip_viewers_user_id_idx on public.trip_viewers (user_id);

alter table public.trip_viewers enable row level security;

create policy "Trip owners and the viewer can read"
  on public.trip_viewers for select
  to authenticated
  using (private.is_trip_owner(trip_id) or user_id = (select auth.uid()));

create policy "Trip owners can add viewers"
  on public.trip_viewers for insert
  to authenticated
  with check (private.is_trip_owner(trip_id));

create policy "Trip owners can remove viewers"
  on public.trip_viewers for delete
  to authenticated
  using (private.is_trip_owner(trip_id));

-- ── Visibility on media and expenses ──────────────────────────────────

alter table public.media add column visibility public.visibility; -- null = same as step/trip
-- Money is private unless the owner shares it.
alter table public.expenses add column visibility public.visibility not null default 'private';

-- ── Helpers ───────────────────────────────────────────────────────────

-- How closed a level is: the stricter of two levels wins.
create function private.visibility_rank(v public.visibility)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case v when 'public' then 0 when 'followers' then 1 when 'selected' then 2 else 3 end;
$$;

-- A step can be more private than its trip, never more public. null = inherit.
create function private.stricter(a public.visibility, b public.visibility)
returns public.visibility
language sql
immutable
set search_path = ''
as $$
  select case
    when a is null then b
    when b is null then a
    when private.visibility_rank(a) >= private.visibility_rank(b) then a
    else b
  end;
$$;

-- Placeholder until follows exist (T-3.1 replaces the body). Until then 'followers'
-- content behaves like 'private'.
create function private.is_follower(p_owner uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select false;
$$;

-- Can the current user see content of p_owner on p_trip at this visibility level?
create function private.can_see(p_owner uuid, p_trip uuid, p_visibility public.visibility)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null and (
    p_owner = (select auth.uid())
    or p_visibility = 'public'
    or (p_visibility = 'followers' and private.is_follower(p_owner))
    or (p_visibility = 'selected' and exists (
      select 1 from public.trip_viewers v
      where v.trip_id = p_trip and v.user_id = (select auth.uid())
    ))
  );
$$;

create function private.in_hidden_zone(p_owner uuid, p_location extensions.geography)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.hidden_zones z
    where z.owner_id = p_owner
      and extensions.st_dwithin(z.center, p_location, z.radius_m)
  );
$$;

-- The rule every view uses for a step: mine, or allowed, published and outside the author's zones.
create function private.can_see_step(p_step uuid)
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
        t.owner_id = (select auth.uid())
        or s.author_id = (select auth.uid())
        or (
          private.can_see(t.owner_id, t.id, private.stricter(t.visibility, s.visibility))
          and (s.publish_after is null or s.publish_after <= now())
          and not private.in_hidden_zone(s.author_id, s.location)
        )
      )
  );
$$;

revoke execute on function
  private.can_see(uuid, uuid, public.visibility),
  private.in_hidden_zone(uuid, extensions.geography),
  private.can_see_step(uuid)
from public;
grant execute on function
  private.can_see(uuid, uuid, public.visibility),
  private.in_hidden_zone(uuid, extensions.geography),
  private.can_see_step(uuid)
to authenticated;

-- ── Trips: followers and selected join public ─────────────────────────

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
  );
$$;

drop policy "Owners and public trips are readable" on public.trips;

create policy "Trips are readable by who their visibility allows"
  on public.trips for select
  to authenticated
  using (private.can_see(owner_id, id, visibility));

-- ── Shared views ──────────────────────────────────────────────────────
-- Views run as their owner, so they read the owner-only base tables; the WHERE clauses below
-- are the access rules. security_barrier stops filters from the caller running before them.

/** Steps as the current user may see them, location blurred to location_precision. */
create view public.shared_steps with (security_barrier = true) as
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
cross join lateral (
  select t.owner_id = (select auth.uid()) or s.author_id = (select auth.uid()) as mine
) o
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

/** Media whose trip, step and own visibility all allow it. No location column exists. */
create view public.shared_media with (security_barrier = true) as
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
  or t.owner_id = (select auth.uid())
  or (
    private.can_see(t.owner_id, t.id, private.stricter(t.visibility, m.visibility))
    and (m.step_id is null or private.can_see_step(m.step_id))
  );

/** Expenses the owner chose to share. The note stays with the payer unless it's public. */
create view public.shared_expenses with (security_barrier = true) as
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
    private.can_see(t.owner_id, t.id, private.stricter(t.visibility, e.visibility))
    and (e.step_id is null or private.can_see_step(e.step_id))
  );

-- Signed-in users only; share links for anonymous visitors come with P-3.3.
revoke all on public.shared_steps, public.shared_media, public.shared_expenses from anon, public;
grant select on public.shared_steps, public.shared_media, public.shared_expenses to authenticated;

-- ── Which bucket a photo belongs in ───────────────────────────────────

-- media-public holds only photos a stranger may see right now: public trip, public (or
-- inheriting) step and photo, published, outside hidden zones. Everything else is private.
create function private.photo_should_be_public(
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

/** For r2-upload: where a new photo for this trip (and step) goes. null if not my trip. */
create function public.photo_upload_bucket(p_trip_id uuid, p_step_id uuid default null)
returns public.media_bucket
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when not private.is_trip_owner(p_trip_id) then null
    when private.photo_should_be_public(p_trip_id, p_step_id, null) then 'public'
    else 'private'
  end::public.media_bucket;
$$;

/**
 * For r2-media "sync": my photos sitting in the wrong bucket after a privacy change,
 * moves to private first.
 */
create function public.media_bucket_moves(p_limit integer default 50)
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
      when private.photo_should_be_public(m.trip_id, m.step_id, m.visibility) then 'public'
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

revoke execute on function
  private.photo_should_be_public(uuid, uuid, public.visibility),
  public.photo_upload_bucket(uuid, uuid),
  public.media_bucket_moves(integer)
from public, anon;
grant execute on function
  private.photo_should_be_public(uuid, uuid, public.visibility),
  public.photo_upload_bucket(uuid, uuid),
  public.media_bucket_moves(integer)
to authenticated;
