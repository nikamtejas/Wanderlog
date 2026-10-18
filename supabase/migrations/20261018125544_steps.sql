create table public.steps (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  trip_day_id uuid,
  -- The member who added the step (always the trip owner until group trips, T-3.3).
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text check (char_length(title) <= 120),
  story text check (char_length(story) <= 20000),
  location extensions.geography(Point, 4326) not null,
  place_name text check (char_length(place_name) <= 200),
  country_code char(2) check (country_code ~ '^[A-Z]{2}$'),
  arrived_at timestamptz not null,
  departed_at timestamptz,
  location_precision public.location_precision not null default 'exact',
  visibility public.visibility, -- null = same as the trip
  publish_after timestamptz, -- delayed sharing: hidden from others until this time
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (departed_at is null or departed_at >= arrived_at),
  foreign key (trip_id, trip_day_id) references public.trip_days (trip_id, id)
    on delete set null (trip_day_id),
  unique (trip_id, id)
);

create index steps_location_idx on public.steps using gist (location);
create index steps_trip_id_arrived_at_idx on public.steps (trip_id, arrived_at);
create index steps_trip_day_id_idx on public.steps (trip_day_id);
create index steps_author_id_idx on public.steps (author_id);

create trigger steps_set_updated_at
  before update on public.steps
  for each row execute function private.set_updated_at();

alter table public.steps enable row level security;

-- V1: owner-only. Others will read steps through privacy views (T-2.2) that apply
-- visibility, location_precision, publish_after and hidden zones. RLS can't blur a
-- column, so opening this table to others would leak exact locations.
create policy "Trip owners can read steps"
  on public.steps for select
  to authenticated
  using (private.is_trip_owner(trip_id));

create policy "Trip owners can add steps"
  on public.steps for insert
  to authenticated
  with check (private.is_trip_owner(trip_id) and author_id = (select auth.uid()));

create policy "Trip owners can update steps"
  on public.steps for update
  to authenticated
  using (private.is_trip_owner(trip_id))
  with check (private.is_trip_owner(trip_id) and author_id = (select auth.uid()));

create policy "Trip owners can delete steps"
  on public.steps for delete
  to authenticated
  using (private.is_trip_owner(trip_id));
