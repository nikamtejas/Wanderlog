-- One diary entry per trip day per author. Private to the author for now; sharing with
-- the trip (and group trips' shared diary) can be added later as an opt-in.
create table public.diary_entries (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  trip_day_id uuid not null,
  author_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null default '' check (char_length(body) <= 50000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (trip_day_id, author_id),
  -- The day must belong to the same trip.
  foreign key (trip_id, trip_day_id) references public.trip_days (trip_id, id) on delete cascade
);

create index diary_entries_trip_id_author_id_idx on public.diary_entries (trip_id, author_id);

create trigger diary_entries_set_updated_at
  before update on public.diary_entries
  for each row execute function private.set_updated_at();

alter table public.diary_entries enable row level security;

create policy "Authors can read their own diary entries"
  on public.diary_entries for select
  to authenticated
  using (author_id = (select auth.uid()));

-- In V1 only the trip owner writes a diary; group members come with group trips (V3).
create policy "Trip owners can write their own diary entries"
  on public.diary_entries for insert
  to authenticated
  with check (author_id = (select auth.uid()) and private.is_trip_owner(trip_id));

create policy "Authors can update their own diary entries"
  on public.diary_entries for update
  to authenticated
  using (author_id = (select auth.uid()))
  with check (author_id = (select auth.uid()) and private.is_trip_owner(trip_id));

create policy "Authors can delete their own diary entries"
  on public.diary_entries for delete
  to authenticated
  using (author_id = (select auth.uid()));
