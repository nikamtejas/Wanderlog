-- Background tracking (T-4.1) uploads points from the phone in batches and retries
-- when the network drops. A point is identified by who recorded it, on which trip,
-- and when, so a retried batch can be inserted with "on conflict do nothing".

-- Drop exact duplicates that may already exist, keeping the first copy.
delete from public.route_points a
using public.route_points b
where a.trip_id = b.trip_id
  and a.user_id = b.user_id
  and a.recorded_at = b.recorded_at
  and a.id > b.id;

-- Also serves the per-user track lookups, so it replaces nothing and adds little.
create unique index route_points_trip_user_recorded_at_key
  on public.route_points (trip_id, user_id, recorded_at);
