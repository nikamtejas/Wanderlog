-- Opt-in live location inside a group trip (T-4.3).
-- A member shares for 1 hour, 8 hours or until the trip ends. Only that trip's joined
-- members see it, it expires by itself, and a point inside the sharer's hidden zones is
-- never stored. Written only through the functions below.

create table public.live_locations (
  trip_id uuid not null references public.trips (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- null: no fix yet, or the sharer is inside one of their hidden zones.
  location extensions.geography(Point, 4326),
  accuracy_m real check (accuracy_m >= 0),
  recorded_at timestamptz,
  started_at timestamptz not null default now(),
  expires_at timestamptz not null,
  primary key (trip_id, user_id),
  check (expires_at > started_at)
);

create index live_locations_location_idx on public.live_locations using gist (location);
-- The trip map reads a trip's active shares; clean-up removes old ones.
create index live_locations_trip_expires_idx on public.live_locations (trip_id, expires_at);
create index live_locations_expires_idx on public.live_locations (expires_at);
create index live_locations_user_idx on public.live_locations (user_id);

alter table public.live_locations enable row level security;

-- ── Helpers ───────────────────────────────────────────────────────────

-- Whether someone (not necessarily me) is a joined member of a trip.
create function private.is_joined_member(p_trip uuid, p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.trip_members m
    where m.trip_id = p_trip and m.user_id = p_user and m.status = 'joined'
  );
$$;

-- ── Reading ───────────────────────────────────────────────────────────

-- I always see my own share. Others see it only while we are both on the trip, it hasn't
-- expired, and the point is outside the sharer's hidden zones (checked again here, so a
-- zone added during a share hides it at once).
create policy "Members see live locations on their trip"
  on public.live_locations for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or (
      private.is_trip_member(trip_id)
      and private.is_joined_member(trip_id, user_id)
      and expires_at > now()
      and location is not null
      and not private.in_hidden_zone(user_id, location)
    )
  );

revoke insert, update, delete on public.live_locations from authenticated, anon;

-- ── Writing ───────────────────────────────────────────────────────────

-- Starts (or restarts) sharing my location on a trip. p_duration: 'hour', 'eight_hours' or
-- 'trip_end'. "Until the trip ends" means the end of its last day, or 7 days while the trip
-- has no end date. Returns when the share expires.
create function public.start_live_location(p_trip_id uuid, p_duration text)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_signed_in();
  trip_end date;
  ends timestamptz;
begin
  if not private.is_joined_member(p_trip_id, uid) then
    raise exception 'not_a_member' using errcode = '42501';
  end if;

  select t.end_date into trip_end from public.trips t where t.id = p_trip_id;
  ends := case p_duration
    when 'hour' then now() + interval '1 hour'
    when 'eight_hours' then now() + interval '8 hours'
    when 'trip_end' then coalesce((trip_end + 1)::timestamptz, now() + interval '7 days')
  end;
  if ends is null then
    raise exception 'invalid_duration' using errcode = '22023';
  end if;
  if ends <= now() then
    raise exception 'trip_ended' using errcode = '22023';
  end if;
  -- Never longer than 30 days, whatever the trip's dates say.
  ends := least(ends, now() + interval '30 days');

  -- Tidy up shares that ended a while ago (anyone's; they are invisible already).
  delete from public.live_locations l where l.expires_at < now() - interval '1 day';

  insert into public.live_locations (trip_id, user_id, started_at, expires_at)
  values (p_trip_id, uid, now(), ends)
  on conflict (trip_id, user_id) do update
    set started_at = excluded.started_at,
        expires_at = excluded.expires_at,
        location = null,
        accuracy_m = null,
        recorded_at = null;
  return ends;
end;
$$;

-- Sends my latest position. Returns false when there is no active share any more (expired,
-- stopped, or I left the trip), so the phone stops sending. Inside one of my hidden zones the
-- position is not stored at all.
create function public.update_live_location(
  p_trip_id uuid,
  p_lat double precision,
  p_lng double precision,
  -- Optional: not every fix reports accuracy; the time defaults to now.
  p_accuracy_m real default null,
  p_recorded_at timestamptz default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_signed_in();
  point extensions.geography;
begin
  if p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'invalid_location' using errcode = '22023';
  end if;
  point := extensions.st_setsrid(extensions.st_makepoint(p_lng, p_lat), 4326)::extensions.geography;
  if private.in_hidden_zone(uid, point) then
    point := null;
  end if;

  update public.live_locations l
  set location = point,
      accuracy_m = case when point is null then null else p_accuracy_m end,
      -- A fix from the future would look live forever.
      recorded_at = least(coalesce(p_recorded_at, now()), now())
  where l.trip_id = p_trip_id
    and l.user_id = uid
    and l.expires_at > now()
    and private.is_joined_member(p_trip_id, uid);
  return found;
end;
$$;

create function public.stop_live_location(p_trip_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.live_locations l
  where l.trip_id = p_trip_id and l.user_id = (select auth.uid());
$$;

-- Leaving or being removed from a trip ends the share right away.
create function private.end_live_location_on_leave()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' or new.status <> 'joined' then
    delete from public.live_locations l
    where l.trip_id = old.trip_id and l.user_id = old.user_id;
  end if;
  return null;
end;
$$;

create trigger trip_members_end_live_location
  after update of status or delete on public.trip_members
  for each row execute function private.end_live_location_on_leave();

-- ── Grants ────────────────────────────────────────────────────────────

revoke execute on function
  private.is_joined_member(uuid, uuid),
  private.end_live_location_on_leave(),
  public.start_live_location(uuid, text),
  public.update_live_location(uuid, double precision, double precision, real, timestamptz),
  public.stop_live_location(uuid)
from public, anon;

-- The select policy calls the helper as the signed-in user.
grant execute on function
  private.is_joined_member(uuid, uuid),
  public.start_live_location(uuid, text),
  public.update_live_location(uuid, double precision, double precision, real, timestamptz),
  public.stop_live_location(uuid)
to authenticated;

-- ── Realtime (postgres_changes applies the policy above per subscriber) ──

alter publication supabase_realtime add table public.live_locations;
