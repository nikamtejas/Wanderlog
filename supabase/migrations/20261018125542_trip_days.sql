create table public.trip_days (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  day_number integer not null check (day_number >= 1),
  date date not null,
  title text check (char_length(title) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (trip_id, day_number),
  unique (trip_id, date),
  -- Lets steps/expenses reference (trip_id, id) so a day always belongs to the same trip.
  unique (trip_id, id)
);

create trigger trip_days_set_updated_at
  before update on public.trip_days
  for each row execute function private.set_updated_at();

alter table public.trip_days enable row level security;

create policy "Days of viewable trips are readable"
  on public.trip_days for select
  to authenticated
  using (private.can_view_trip(trip_id));

create policy "Trip owners can add days"
  on public.trip_days for insert
  to authenticated
  with check (private.is_trip_owner(trip_id));

create policy "Trip owners can update days"
  on public.trip_days for update
  to authenticated
  using (private.is_trip_owner(trip_id))
  with check (private.is_trip_owner(trip_id));

create policy "Trip owners can delete days"
  on public.trip_days for delete
  to authenticated
  using (private.is_trip_owner(trip_id));
