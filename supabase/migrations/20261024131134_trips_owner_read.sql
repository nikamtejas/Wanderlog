-- Fix: creating a trip from the app failed with "new row violates row-level security".
-- The app inserts a trip and reads it back (insert … returning). The read policy only called
-- private.can_view_trip(id), which looks the trip up by id inside a stable function; during
-- the insert that lookup can't see the new row yet, so even the owner was refused.
-- The owner check now runs on the row itself first. Who can read trips doesn't change:
-- can_view_trip already let owners in once the row exists.

drop policy "Trips are readable by members, invitees and who their visibility allows"
  on public.trips;

create policy "Trips are readable by members, invitees and who their visibility allows"
  on public.trips for select
  to authenticated
  using (owner_id = (select auth.uid()) or private.can_view_trip(id));
