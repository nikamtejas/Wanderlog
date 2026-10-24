-- P-4.4 (part C): "On this day". My own steps from the same calendar day in earlier years, in
-- my time zone, with a photo to show. Only the author's own steps: memories are personal.

-- One range scan per past year.
create index steps_author_arrived_idx on public.steps (author_id, arrived_at);

/**
 * My steps on p_date's month and day in every earlier year, newest year first.
 * p_time_zone is an IANA name ("Europe/Lisbon"); an unknown one falls back to UTC.
 * On 29 February only leap years match.
 */
create function public.on_this_day(
  p_date date,
  p_time_zone text default 'UTC',
  p_limit integer default 20
)
returns table (
  step_id uuid,
  trip_id uuid,
  trip_title text,
  title text,
  place_name text,
  arrived_at timestamptz,
  years_ago integer,
  photo_id uuid,
  photo_object_key text
)
language sql
stable
set search_path = ''
as $$
  with zone as (
    select case
      when exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p_time_zone)
        then p_time_zone
      else 'UTC'
    end as name
  ),
  span as (
    select extract(year from min(s.arrived_at))::integer as first_year
    from public.steps s
    where s.author_id = (select auth.uid())
  ),
  days as (
    select y as year, case
      when extract(month from p_date) = 2 and extract(day from p_date) = 29
        and not (y % 4 = 0 and (y % 100 <> 0 or y % 400 = 0)) then null
      else make_date(y, extract(month from p_date)::integer, extract(day from p_date)::integer)
    end as day
    from span, generate_series(span.first_year, extract(year from p_date)::integer - 1) y
  )
  select
    s.id,
    s.trip_id,
    t.title,
    s.title,
    s.place_name,
    s.arrived_at,
    extract(year from p_date)::integer - d.year,
    photo.id,
    photo.object_key
  from days d
  cross join zone
  join public.steps s
    on s.author_id = (select auth.uid())
    and s.arrived_at >= (d.day::timestamp at time zone zone.name)
    and s.arrived_at < ((d.day + 1)::timestamp at time zone zone.name)
  join public.trips t on t.id = s.trip_id
  left join lateral (
    select m.id, m.object_key
    from public.media m
    where m.step_id = s.id and m.kind = 'photo' and m.object_key is not null
    order by m.taken_at nulls last, m.created_at
    limit 1
  ) photo on true
  where d.day is not null
  order by d.year desc, s.arrived_at
  limit least(greatest(p_limit, 1), 50);
$$;

revoke execute on function public.on_this_day(date, text, integer) from public, anon;
grant execute on function public.on_this_day(date, text, integer) to authenticated;
