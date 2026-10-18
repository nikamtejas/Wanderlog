-- Raw GPS track. Append-only; can grow large with background tracking (T-4.1).
create table public.route_points (
  id bigint generated always as identity primary key,
  trip_id uuid not null references public.trips (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  location extensions.geography(Point, 4326) not null,
  recorded_at timestamptz not null,
  accuracy_m real check (accuracy_m >= 0),
  altitude_m real
);

create index route_points_location_idx on public.route_points using gist (location);
create index route_points_trip_id_recorded_at_idx on public.route_points (trip_id, recorded_at);
create index route_points_user_id_idx on public.route_points (user_id);

alter table public.route_points enable row level security;

-- Owner-only. Replay for others will use a simplified, privacy-filtered view.
create policy "Trip owners can read route points"
  on public.route_points for select
  to authenticated
  using (private.is_trip_owner(trip_id));

create policy "Trip owners can add route points"
  on public.route_points for insert
  to authenticated
  with check (private.is_trip_owner(trip_id) and user_id = (select auth.uid()));

create policy "Trip owners can delete route points"
  on public.route_points for delete
  to authenticated
  using (private.is_trip_owner(trip_id));
