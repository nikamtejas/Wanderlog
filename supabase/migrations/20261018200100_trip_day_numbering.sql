-- trip_days.day_number is derived from the trip's start date: Day 1 = start_date.
-- The database keeps it correct so the app (and the diary) can trust it.

-- Renumbering shifts many rows at once, so the uniqueness check must wait until commit.
alter table public.trip_days drop constraint trip_days_trip_id_day_number_key;
alter table public.trip_days
  add constraint trip_days_trip_id_day_number_key unique (trip_id, day_number)
  deferrable initially deferred;

-- Sets day_number on insert, and when a day's date or trip changes.
create function private.set_trip_day_number()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  trip_start date;
begin
  select t.start_date into trip_start from public.trips t where t.id = new.trip_id;

  if new.date < trip_start then
    raise exception 'Day % is before the trip starts (%)', new.date, trip_start
      using errcode = 'check_violation';
  end if;

  new.day_number := (new.date - trip_start) + 1;
  return new;
end;
$$;

create trigger trip_days_set_day_number
  before insert or update of date, trip_id on public.trip_days
  for each row execute function private.set_trip_day_number();

-- Renumbers every day of a trip when its start date moves. Fails (check_violation)
-- if the new start date is after an existing day, so no day ends up before Day 1.
create function private.renumber_trip_days()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.trip_days d
  set day_number = (d.date - new.start_date) + 1
  where d.trip_id = new.id;
  return null;
end;
$$;

create trigger trips_renumber_days
  after update of start_date on public.trips
  for each row
  when (old.start_date is distinct from new.start_date)
  execute function private.renumber_trip_days();

-- Returns the id of the trip's day for p_date, creating it if needed.
-- Runs as the caller, so RLS still decides who may add days.
create function public.ensure_trip_day(p_trip_id uuid, p_date date)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  day_id uuid;
begin
  insert into public.trip_days (trip_id, date)
  values (p_trip_id, p_date)
  on conflict (trip_id, date) do nothing
  returning id into day_id;

  if day_id is null then
    select d.id into day_id
    from public.trip_days d
    where d.trip_id = p_trip_id and d.date = p_date;
  end if;

  return day_id;
end;
$$;

revoke execute on function public.ensure_trip_day(uuid, date) from public, anon;
grant execute on function public.ensure_trip_day(uuid, date) to authenticated;
