-- P-4.3 (part A): plan before you go, start from someone else's trip, and keep a bucket list.
--
-- Planned stops and the budget belong to the trip's group only: future whereabouts and money
-- are never shown to followers or the public, whatever the trip's visibility. A planned stop
-- becomes a real step once you're there (step_id links them).
-- "Copy as template" copies a public trip's route as planned stops into a new private trip of
-- mine, through shared_steps, so blurred places stay blurred and hidden ones stay out.
-- Bucket list items are private unless their owner shares one, like trips.

-- ── Planned stops ─────────────────────────────────────────────────────

create table public.planned_stops (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  created_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text check (char_length(btrim(title)) between 1 and 120),
  place_name text check (char_length(place_name) <= 200),
  location extensions.geography(Point, 4326),
  country_code char(2) check (country_code ~ '^[A-Z]{2}$'),
  planned_date date,
  nights smallint check (nights between 0 and 365),
  estimated_cost numeric(12, 2) check (estimated_cost >= 0),
  estimated_currency char(3) check (estimated_currency ~ '^[A-Z]{3}$'),
  note text check (char_length(note) <= 2000),
  -- Order within the plan (stops without a date sort by this alone).
  position integer not null default 0,
  -- Set once the stop was visited and turned into a step.
  step_id uuid references public.steps (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (title is not null or place_name is not null),
  check ((estimated_cost is null) = (estimated_currency is null))
);

create index planned_stops_trip_idx on public.planned_stops (trip_id, planned_date, position);
create index planned_stops_location_idx on public.planned_stops using gist (location);
create index planned_stops_created_by_idx on public.planned_stops (created_by);
create index planned_stops_step_idx on public.planned_stops (step_id) where step_id is not null;

create trigger planned_stops_set_updated_at
  before update on public.planned_stops
  for each row execute function private.set_updated_at();

-- Who made a stop is set here; a linked step must be on the same trip.
create function private.planned_stops_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce(auth.uid(), new.created_by);
    new.created_at := now();
  end if;
  if new.step_id is not null and not exists (
    select 1 from public.steps s where s.id = new.step_id and s.trip_id = new.trip_id
  ) then
    raise exception 'step_not_on_trip' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger planned_stops_before_write
  before insert or update on public.planned_stops
  for each row execute function private.planned_stops_before_write();

alter table public.planned_stops enable row level security;

-- Members (viewers too) see the plan; nobody outside the group does.
create policy "Members read the plan"
  on public.planned_stops for select
  to authenticated
  using (private.is_trip_member(trip_id));

create policy "Contributors add stops"
  on public.planned_stops for insert
  to authenticated
  with check (created_by = (select auth.uid()) and private.is_trip_contributor(trip_id));

-- Anyone who can add to the trip can reorder and edit the plan: it's planned together.
create policy "Contributors edit the plan"
  on public.planned_stops for update
  to authenticated
  using (private.is_trip_contributor(trip_id))
  with check (private.is_trip_contributor(trip_id));

create policy "Authors and managers remove stops"
  on public.planned_stops for delete
  to authenticated
  using (
    (created_by = (select auth.uid()) and private.is_trip_contributor(trip_id))
    or private.is_trip_manager(trip_id)
  );

revoke insert, update on public.planned_stops from authenticated, anon;
grant insert (
  trip_id, title, place_name, location, country_code, planned_date, nights,
  estimated_cost, estimated_currency, note, position
) on public.planned_stops to authenticated;
grant update (
  title, place_name, location, country_code, planned_date, nights,
  estimated_cost, estimated_currency, note, position, step_id
) on public.planned_stops to authenticated;

-- ── Budget (one per trip, group only) ─────────────────────────────────

create table public.trip_budgets (
  trip_id uuid primary key references public.trips (id) on delete cascade,
  amount numeric(12, 2) not null check (amount >= 0),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  updated_at timestamptz not null default now()
);

create trigger trip_budgets_set_updated_at
  before update on public.trip_budgets
  for each row execute function private.set_updated_at();

alter table public.trip_budgets enable row level security;

create policy "Members read the budget"
  on public.trip_budgets for select
  to authenticated
  using (private.is_trip_member(trip_id));

create policy "Managers set the budget"
  on public.trip_budgets for insert
  to authenticated
  with check (private.is_trip_manager(trip_id));

create policy "Managers change the budget"
  on public.trip_budgets for update
  to authenticated
  using (private.is_trip_manager(trip_id))
  with check (private.is_trip_manager(trip_id));

create policy "Managers remove the budget"
  on public.trip_budgets for delete
  to authenticated
  using (private.is_trip_manager(trip_id));

revoke insert, update on public.trip_budgets from authenticated, anon;
grant insert (trip_id, amount, currency) on public.trip_budgets to authenticated;
grant update (amount, currency) on public.trip_budgets to authenticated;

-- ── Copy as template ──────────────────────────────────────────────────

-- "Based on <trip>"; becomes null if the original trip is deleted.
alter table public.trips
  add column template_of uuid references public.trips (id) on delete set null;
create index trips_template_of_idx on public.trips (template_of) where template_of is not null;

/**
 * Starts a new private trip of mine from a public trip I can see: same length, starting on
 * p_start_date, its route as planned stops (place, title, day). Stories and photos stay with
 * their authors. Places come through shared_steps, so I get only what I'm allowed to see.
 * Returns the new trip's id.
 */
create function public.copy_trip_as_template(
  p_trip_id uuid,
  p_start_date date,
  p_title text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_signed_in();
  src public.trips;
  new_id uuid;
begin
  if p_start_date is null then
    raise exception 'invalid_start_date' using errcode = '22023';
  end if;
  select t.* into src from public.trips t where t.id = p_trip_id;
  if src.id is null or src.visibility <> 'public' or not private.can_view_trip(p_trip_id) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  insert into public.trips (owner_id, title, start_date, end_date, visibility, template_of)
  values (
    uid,
    left(coalesce(nullif(btrim(p_title), ''), src.title), 120),
    p_start_date,
    case when src.end_date is not null then p_start_date + (src.end_date - src.start_date) end,
    'private',
    src.id
  )
  returning id into new_id;

  -- At most 300 stops; day offsets in UTC (the database doesn't know the traveller's zone).
  insert into public.planned_stops (
    trip_id, created_by, title, place_name, location, country_code, planned_date, position
  )
  select
    new_id,
    uid,
    nullif(btrim(s.title), ''),
    s.place_name,
    s.location,
    s.country_code,
    p_start_date + greatest(0, (s.arrived_at at time zone 'UTC')::date - src.start_date),
    (row_number() over (order by s.arrived_at, s.id))::integer
  from public.shared_steps s
  where s.trip_id = p_trip_id
    and s.location is not null
    and coalesce(s.place_name, nullif(btrim(s.title), '')) is not null
  order by s.arrived_at, s.id
  limit 300;

  return new_id;
end;
$$;

-- ── Bucket list ───────────────────────────────────────────────────────

create table public.bucket_list_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  place_name text check (char_length(place_name) <= 200),
  location extensions.geography(Point, 4326),
  country_code char(2) check (country_code ~ '^[A-Z]{2}$'),
  note text check (char_length(note) <= 2000),
  visibility public.visibility not null default 'private'
    check (visibility in ('public', 'followers', 'private')),
  -- When it was ticked off; optionally the trip that did it.
  done_at timestamptz,
  done_trip_id uuid references public.trips (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (done_trip_id is null or done_at is not null)
);

create index bucket_list_owner_idx on public.bucket_list_items (owner_id, done_at nulls first, created_at desc);
create index bucket_list_location_idx on public.bucket_list_items using gist (location);

create trigger bucket_list_items_set_updated_at
  before update on public.bucket_list_items
  for each row execute function private.set_updated_at();

create function private.bucket_list_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.owner_id := coalesce(auth.uid(), new.owner_id);
  new.created_at := now();
  return new;
end;
$$;

create trigger bucket_list_before_insert
  before insert on public.bucket_list_items
  for each row execute function private.bucket_list_before_insert();

alter table public.bucket_list_items enable row level security;

-- Mine; others' only as their visibility allows (blocks and private accounts apply), and never
-- a place inside the owner's hidden zones.
create policy "Owners and allowed people read bucket list items"
  on public.bucket_list_items for select
  to authenticated
  using (
    owner_id = (select auth.uid())
    or (
      private.can_see(owner_id, null, visibility)
      and (location is null or not private.in_hidden_zone(owner_id, location))
    )
  );

create policy "Owners add bucket list items"
  on public.bucket_list_items for insert
  to authenticated
  with check (owner_id = (select auth.uid()));

create policy "Owners edit bucket list items"
  on public.bucket_list_items for update
  to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and (done_trip_id is null or private.is_trip_member(done_trip_id))
  );

create policy "Owners remove bucket list items"
  on public.bucket_list_items for delete
  to authenticated
  using (owner_id = (select auth.uid()));

revoke insert, update on public.bucket_list_items from authenticated, anon;
grant insert (title, place_name, location, country_code, note, visibility)
  on public.bucket_list_items to authenticated;
grant update (title, place_name, location, country_code, note, visibility, done_at, done_trip_id)
  on public.bucket_list_items to authenticated;

-- ── Grants and Realtime ───────────────────────────────────────────────

revoke execute on function
  private.planned_stops_before_write(),
  private.bucket_list_before_insert(),
  public.copy_trip_as_template(uuid, date, text)
from public, anon;

grant execute on function public.copy_trip_as_template(uuid, date, text) to authenticated;

-- A group planning together sees each other's changes (postgres_changes applies the policy).
alter publication supabase_realtime add table public.planned_stops;
