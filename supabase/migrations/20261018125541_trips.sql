create table public.trips (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  description text check (char_length(description) <= 2000),
  start_date date not null,
  end_date date, -- null while the trip is ongoing
  visibility public.visibility not null default 'private',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or end_date >= start_date)
);

create index trips_owner_id_start_date_idx on public.trips (owner_id, start_date desc);
create index trips_public_created_at_idx on public.trips (created_at desc)
  where visibility = 'public';

create trigger trips_set_updated_at
  before update on public.trips
  for each row execute function private.set_updated_at();

-- Helpers for child-table policies. SECURITY DEFINER so they can read trips without
-- re-running trips' own RLS on every child row.
create function private.is_trip_owner(p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.trips t
    where t.id = p_trip_id and t.owner_id = (select auth.uid())
  );
$$;

create function private.can_view_trip(p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.trips t
    where t.id = p_trip_id
      and (t.owner_id = (select auth.uid()) or t.visibility = 'public')
  );
$$;

revoke execute on function private.is_trip_owner(uuid), private.can_view_trip(uuid) from public;
grant execute on function private.is_trip_owner(uuid), private.can_view_trip(uuid)
  to authenticated, anon;

alter table public.trips enable row level security;

create policy "Owners and public trips are readable"
  on public.trips for select
  to authenticated
  using (owner_id = (select auth.uid()) or visibility = 'public');

create policy "Users can create their own trips"
  on public.trips for insert
  to authenticated
  with check (owner_id = (select auth.uid()));

create policy "Owners can update their trips"
  on public.trips for update
  to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy "Owners can delete their trips"
  on public.trips for delete
  to authenticated
  using (owner_id = (select auth.uid()));
