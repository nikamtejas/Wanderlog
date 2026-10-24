-- P-4.1 (part A): events. Meetups, group hikes, festivals and tours with a date, a meeting
-- point, an optional capacity and RSVPs (going / maybe / waitlist / declined).
--
-- Capacity and the waitlist live here: every RSVP, approval and removal locks the event row
-- first, so concurrent RSVPs can't overbook it, and a freed spot goes to the longest-waiting
-- person. Open events can require the host's approval ('requested' until then).
--
-- The base table is the host's alone; everyone else reads shared_events, which shows the
-- exact meeting point only to confirmed attendees when the host asks for that (and never
-- inside the host's hidden zones), and otherwise a nearby city or a ~5 km grid point.
-- Event chat reuses messages (event_id instead of trip_id). Reports go to event_reports.

create type public.event_kind as enum ('meetup', 'hike', 'festival', 'tour');
-- 'requested': waiting for the host's approval (events with requires_approval).
create type public.event_attendee_status as enum ('going', 'maybe', 'waitlist', 'declined', 'requested');

-- ── Tables (before the helpers, which read them) ──────────────────────

create table public.events (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  -- Optional: the trip this event is part of (one the host is on).
  trip_id uuid references public.trips (id) on delete set null,
  kind public.event_kind not null,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text check (char_length(description) <= 4000),
  starts_at timestamptz not null,
  ends_at timestamptz,
  -- The exact meeting point, its label ("Café Central, Herrengasse 14") and directions.
  location extensions.geography(Point, 4326) not null,
  place_name text check (char_length(place_name) <= 200),
  meeting_note text check (char_length(meeting_note) <= 1000),
  -- Set by the database from location: the nearest city within 50 km, or a ~5 km grid point.
  area_location extensions.geography(Point, 4326) not null,
  city text,
  country_code char(2),
  -- Where discovery puts the event: area_location while the exact point is hidden.
  map_location extensions.geography(Point, 4326) not null,
  capacity integer check (capacity between 1 and 1000), -- null = no limit
  visibility public.visibility not null default 'public' check (visibility in ('public', 'followers')),
  requires_approval boolean not null default false,
  -- Exact meeting point, place and directions only for confirmed ('going') attendees.
  hide_exact_location boolean not null default false,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at and ends_at <= starts_at + interval '30 days')
);

create index events_map_location_idx on public.events using gist (map_location);
create index events_starts_idx on public.events (starts_at, id) where cancelled_at is null;
create index events_city_idx on public.events (lower(city), starts_at);
create index events_host_idx on public.events (host_id, starts_at desc);
create index events_trip_idx on public.events (trip_id) where trip_id is not null;

create trigger events_set_updated_at
  before update on public.events
  for each row execute function private.set_updated_at();

-- Written only by the functions below, never directly by the app. The host isn't a row here
-- and doesn't take a spot.
create table public.event_attendees (
  event_id uuid not null references public.events (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status public.event_attendee_status not null,
  -- The host approved them (events with requires_approval): they may switch between
  -- going and maybe without asking again.
  approved boolean not null default false,
  -- Waitlist order.
  waitlisted_at timestamptz,
  -- Removed by the host: can't RSVP again.
  removed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (event_id, user_id),
  check ((status = 'waitlist') = (waitlisted_at is not null)),
  check (removed_at is null or status = 'declined')
);

create index event_attendees_event_idx on public.event_attendees (event_id, status, waitlisted_at);
create index event_attendees_user_idx on public.event_attendees (user_id, status);

create trigger event_attendees_set_updated_at
  before update on public.event_attendees
  for each row execute function private.set_updated_at();

-- Read by moderators with the service role; reporters only see their own reports.
create table public.event_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  event_id uuid references public.events (id) on delete set null,
  -- An attendee, the host, or the sender of message_id (filled in when the app doesn't send it).
  reported_user_id uuid references public.profiles (id) on delete set null,
  message_id uuid references public.messages (id) on delete set null,
  reason public.report_reason not null,
  details text check (char_length(details) <= 1000),
  created_at timestamptz not null default now(),
  check (num_nonnulls(event_id, reported_user_id, message_id) >= 1)
);

create index event_reports_created_idx on public.event_reports (created_at desc);
create index event_reports_reporter_idx on public.event_reports (reporter_id);
create index event_reports_event_idx on public.event_reports (event_id);

-- ── Helpers ───────────────────────────────────────────────────────────

create function private.is_event_host(p_event uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.events e where e.id = p_event and e.host_id = (select auth.uid())
  );
$$;

/** My RSVP to an event; null when I have none or the host removed me. */
create function private.my_event_status(p_event uuid)
returns public.event_attendee_status
language sql
stable
security definer
set search_path = ''
as $$
  select a.status from public.event_attendees a
  where a.event_id = p_event and a.user_id = (select auth.uid()) and a.removed_at is null;
$$;

-- The host; anyone the event's visibility allows (blocks and private accounts apply, as for
-- trips); and anyone who has RSVP'd, unless they and the host have blocked each other.
create function private.can_see_event(p_event uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.events e
    where e.id = p_event
      and (
        e.host_id = (select auth.uid())
        or private.can_see(e.host_id, null, e.visibility)
        or (
          not private.is_blocked_with(e.host_id)
          and exists (
            select 1 from public.event_attendees a
            where a.event_id = e.id and a.user_id = (select auth.uid()) and a.removed_at is null
          )
        )
      )
  );
$$;

/** Event chat and the guest list: the host and confirmed attendees. */
create function private.is_event_insider(p_event uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_event_host(p_event)
    or (private.my_event_status(p_event) = 'going' and private.can_see_event(p_event));
$$;

/** Is there a free spot? Call with the event row locked. */
create function private.event_has_room(p_event uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select e.capacity is null or e.capacity > (
    select count(*) from public.event_attendees a where a.event_id = e.id and a.status = 'going'
  )
  from public.events e where e.id = p_event;
$$;

/** Moves the longest-waiting people up while there is room. Call with the event row locked. */
create function private.promote_waitlist(p_event uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  next_user uuid;
begin
  loop
    exit when not private.event_has_room(p_event);
    select a.user_id into next_user from public.event_attendees a
    where a.event_id = p_event and a.status = 'waitlist'
    order by a.waitlisted_at, a.user_id
    limit 1;
    exit when next_user is null;
    update public.event_attendees a set status = 'going', waitlisted_at = null
    where a.event_id = p_event and a.user_id = next_user;
    next_user := null;
  end loop;
end;
$$;

/** Locks the event (so RSVPs are taken one at a time) and returns it; not_found if I can't see it. */
create function private.lock_event(p_event uuid)
returns public.events
language plpgsql
security definer
set search_path = ''
as $$
declare
  ev public.events;
begin
  select e.* into ev from public.events e where e.id = p_event for no key update;
  if ev.id is null or not private.can_see_event(p_event) then
    raise exception 'not_found' using errcode = 'P0002';
  end if;
  return ev;
end;
$$;

-- ── Events: the host writes the table, everyone reads shared_events ───

-- The database sets the host, the timestamps and the blurred points. Cancelling is final.
create function private.events_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  nearest record;
begin
  if tg_op = 'INSERT' then
    new.host_id := coalesce(auth.uid(), new.host_id);
    new.created_at := now();
    new.cancelled_at := null;
  else
    new.cancelled_at := coalesce(old.cancelled_at, case when new.cancelled_at is not null then now() end);
  end if;

  -- Only a trip the host is on (or, as the service role, any trip).
  if new.trip_id is not null
    and (tg_op = 'INSERT' or new.trip_id is distinct from old.trip_id)
    and auth.uid() is not null
    and not private.is_trip_member(new.trip_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  if tg_op = 'INSERT' or not extensions.st_equals(
    new.location::extensions.geometry, old.location::extensions.geometry
  ) then
    select p.name, p.country_code, p.location into nearest
    from private.places p
    where extensions.st_dwithin(p.location, new.location, 50000)
    order by p.location operator(extensions.<->) new.location
    limit 1;
    new.city := nearest.name;
    new.country_code := nearest.country_code;
    new.area_location := coalesce(
      nearest.location,
      extensions.st_snaptogrid(new.location::extensions.geometry, 0.05)::extensions.geography
    );
  end if;
  -- An exact point inside one of the host's hidden zones is never put on the map.
  new.map_location := case
    when new.hide_exact_location or private.in_hidden_zone(new.host_id, new.location)
      then new.area_location
    else new.location
  end;
  return new;
end;
$$;

create trigger events_before_write
  before insert or update on public.events
  for each row execute function private.events_before_write();

-- More spots move people up from the waitlist; fewer spots than people going isn't allowed.
create function private.events_after_capacity_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.capacity is not null and new.capacity < (
    select count(*) from public.event_attendees a where a.event_id = new.id and a.status = 'going'
  ) then
    raise exception 'capacity_below_going' using errcode = '23514';
  end if;
  perform private.promote_waitlist(new.id);
  return null;
end;
$$;

create trigger events_after_capacity_change
  after update of capacity on public.events
  for each row
  when (old.capacity is distinct from new.capacity)
  execute function private.events_after_capacity_change();

alter table public.events enable row level security;

create policy "Hosts read their events"
  on public.events for select
  to authenticated
  using (host_id = (select auth.uid()));

create policy "Users host events"
  on public.events for insert
  to authenticated
  with check (host_id = (select auth.uid()) and not private.is_blocked_with(host_id));

create policy "Hosts update their events"
  on public.events for update
  to authenticated
  using (host_id = (select auth.uid()))
  with check (host_id = (select auth.uid()));

create policy "Hosts delete their events"
  on public.events for delete
  to authenticated
  using (host_id = (select auth.uid()));

revoke insert, update on public.events from authenticated, anon;
grant insert (
  trip_id, kind, title, description, starts_at, ends_at, location, place_name, meeting_note,
  capacity, visibility, requires_approval, hide_exact_location
) on public.events to authenticated;
grant update (
  trip_id, kind, title, description, starts_at, ends_at, location, place_name, meeting_note,
  capacity, visibility, requires_approval, hide_exact_location, cancelled_at
) on public.events to authenticated;

-- What everyone sees of an event, with counts and my own RSVP.
create view public.shared_events with (security_barrier = true) as
select
  e.id,
  e.host_id,
  host.display_name as host_name,
  host.username::text as host_username,
  host.avatar_url as host_avatar_url,
  case when e.trip_id is not null and private.can_view_trip(e.trip_id) then e.trip_id end as trip_id,
  e.kind,
  e.title,
  e.description,
  e.starts_at,
  e.ends_at,
  case when x.exact then e.location else e.area_location end as location,
  case when x.exact then e.place_name else coalesce(e.city, country.name) end as place_name,
  case when x.exact then e.meeting_note end as meeting_note,
  x.exact as exact_location,
  e.city,
  e.country_code,
  e.map_location,
  e.capacity,
  e.visibility,
  e.requires_approval,
  e.hide_exact_location,
  e.cancelled_at,
  e.created_at,
  counts.going as going_count,
  counts.maybe as maybe_count,
  counts.waitlist as waitlist_count,
  -- Join requests waiting for approval: only the host gets a number.
  case when me.host then counts.requested end as requested_count,
  me.status as my_status,
  me.removed
from public.events e
join public.profiles host on host.id = e.host_id
left join private.countries country on country.code = e.country_code
cross join lateral (
  select
    e.host_id = (select auth.uid()) as host,
    a.status,
    coalesce(a.removed_at is not null, false) as removed
  from (select 1) one
  left join public.event_attendees a
    on a.event_id = e.id and a.user_id = (select auth.uid())
) me
cross join lateral (
  select
    me.host
    or (
      (not e.hide_exact_location or (me.status = 'going' and not me.removed))
      and not private.in_hidden_zone(e.host_id, e.location)
    ) as exact
) x
cross join lateral (
  select
    count(*) filter (where a.status = 'going') as going,
    count(*) filter (where a.status = 'maybe') as maybe,
    count(*) filter (where a.status = 'waitlist') as waitlist,
    count(*) filter (where a.status = 'requested') as requested
  from public.event_attendees a
  where a.event_id = e.id
) counts
where private.can_see_event(e.id);

revoke all on public.shared_events from anon;
grant select on public.shared_events to authenticated;

/**
 * Upcoming events to discover, soonest first: inside a map box (west, south, east, north),
 * between two times (default: from now), of some kinds, in a city. Keyset paging: pass the
 * last row's starts_at and id. Cancelled events are left out.
 */
create function public.discover_events(
  p_west double precision default null,
  p_south double precision default null,
  p_east double precision default null,
  p_north double precision default null,
  p_from timestamptz default null,
  p_to timestamptz default null,
  p_kinds public.event_kind[] default null,
  p_city text default null,
  p_after_starts_at timestamptz default null,
  p_after_id uuid default null,
  p_limit integer default 30
)
returns setof public.shared_events
language sql
stable
set search_path = ''
as $$
  select e.*
  from public.shared_events e
  where e.cancelled_at is null
    and coalesce(e.ends_at, e.starts_at) >= coalesce(p_from, now())
    and (p_to is null or e.starts_at < p_to)
    and (p_kinds is null or e.kind = any (p_kinds))
    and (
      nullif(btrim(p_city), '') is null
      or strpos(lower(e.city), lower(btrim(p_city))) > 0
    )
    and (
      p_west is null or p_south is null or p_east is null or p_north is null
      or extensions.st_intersects(
        e.map_location,
        extensions.st_makeenvelope(p_west, p_south, p_east, p_north, 4326)::extensions.geography
      )
    )
    and (
      p_after_starts_at is null
      or (e.starts_at, e.id) > (p_after_starts_at, coalesce(p_after_id, '00000000-0000-0000-0000-000000000000'))
    )
  order by e.starts_at, e.id
  limit least(greatest(p_limit, 1), 100);
$$;

-- ── Attendees: read with RLS, change through the functions below ──────

alter table public.event_attendees enable row level security;

-- My own row; everything for the host; the guest list (going and maybe) for confirmed
-- attendees, without people they have blocked or who blocked them.
create policy "Attendees see the guest list, hosts see everyone"
  on public.event_attendees for select
  to authenticated
  using (
    user_id = (select auth.uid())
    or private.is_event_host(event_id)
    or (
      status in ('going', 'maybe')
      and private.is_event_insider(event_id)
      and not private.is_blocked_with(user_id)
    )
  );

-- No insert/update/delete policies: RSVPs change only through the functions below.

/**
 * RSVP 'going', 'maybe' or 'declined'. Returns where I ended up: 'going', or 'waitlist' when
 * the event is full, or 'requested' while the host still has to approve me. Giving up a spot
 * moves the first person on the waitlist up.
 */
create function public.rsvp_event(p_event_id uuid, p_status public.event_attendee_status)
returns public.event_attendee_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := private.require_signed_in();
  ev public.events;
  me public.event_attendees;
  result public.event_attendee_status;
begin
  if p_status not in ('going', 'maybe', 'declined') then
    raise exception 'invalid_status' using errcode = '22023';
  end if;
  ev := private.lock_event(p_event_id);
  if ev.host_id = uid then
    raise exception 'not_allowed' using errcode = '42501';
  end if;

  select a.* into me from public.event_attendees a
  where a.event_id = p_event_id and a.user_id = uid
  for update;
  if me.removed_at is not null then
    raise exception 'removed' using errcode = '42501';
  end if;
  -- Saying no still works after the start or a cancellation; saying yes doesn't.
  if p_status <> 'declined'
    and (ev.cancelled_at is not null or coalesce(ev.ends_at, ev.starts_at) <= now()) then
    raise exception 'event_closed' using errcode = '22023';
  end if;

  if p_status = 'going' then
    if me.status in ('going', 'waitlist', 'requested') then
      return me.status;
    elsif ev.requires_approval and not coalesce(me.approved, false) then
      result := 'requested';
    elsif private.event_has_room(p_event_id) then
      result := 'going';
    else
      result := 'waitlist';
    end if;
  else
    result := p_status;
  end if;

  insert into public.event_attendees (event_id, user_id, status, waitlisted_at)
  values (p_event_id, uid, result, case when result = 'waitlist' then now() end)
  on conflict (event_id, user_id) do update
    set status = excluded.status, waitlisted_at = excluded.waitlisted_at;

  if me.status = 'going' and result <> 'going' then
    perform private.promote_waitlist(p_event_id);
  end if;
  return result;
end;
$$;

/** The host approves (true) or declines (false) a request. Returns 'going', 'waitlist' or 'declined'. */
create function public.respond_to_event_request(
  p_event_id uuid,
  p_user_id uuid,
  p_approve boolean
)
returns public.event_attendee_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  result public.event_attendee_status;
begin
  perform private.require_signed_in();
  perform private.lock_event(p_event_id);
  if not private.is_event_host(p_event_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  perform 1 from public.event_attendees a
  where a.event_id = p_event_id and a.user_id = p_user_id and a.status = 'requested'
  for update;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  result := case
    when not p_approve then 'declined'
    when private.event_has_room(p_event_id) then 'going'
    else 'waitlist'
  end;
  update public.event_attendees a
  set status = result,
      approved = p_approve,
      waitlisted_at = case when result = 'waitlist' then now() end
  where a.event_id = p_event_id and a.user_id = p_user_id;
  return result;
end;
$$;

/** The host removes someone (any status). They can't RSVP again; their spot is passed on. */
create function public.remove_event_attendee(p_event_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  was public.event_attendee_status;
begin
  perform private.require_signed_in();
  perform private.lock_event(p_event_id);
  if not private.is_event_host(p_event_id) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select a.status into was from public.event_attendees a
  where a.event_id = p_event_id and a.user_id = p_user_id and a.removed_at is null
  for update;
  if was is null then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  update public.event_attendees a
  set status = 'declined', approved = false, waitlisted_at = null, removed_at = now()
  where a.event_id = p_event_id and a.user_id = p_user_id;
  if was = 'going' then
    perform private.promote_waitlist(p_event_id);
  end if;
end;
$$;

-- ── Event chat (messages with event_id instead of trip_id) ────────────

alter table public.messages alter column trip_id drop not null;
alter table public.messages
  add column event_id uuid references public.events (id) on delete cascade;
alter table public.messages
  add constraint messages_trip_or_event check (num_nonnulls(trip_id, event_id) = 1);
-- Photos in chat are trip photos; event chat is text only for now.
alter table public.messages
  add constraint messages_event_text_only check (event_id is null or media_id is null);

create index messages_event_created_idx on public.messages (event_id, created_at desc, id)
  where event_id is not null;

-- The host and confirmed attendees, without messages from people they have blocked.
create policy "Attendees read the event chat"
  on public.messages for select
  to authenticated
  using (
    event_id is not null
    and private.is_event_insider(event_id)
    and not private.is_blocked_with(sender_id)
  );

create policy "Attendees post in the event chat as themselves"
  on public.messages for insert
  to authenticated
  with check (
    sender_id = (select auth.uid())
    and event_id is not null
    and media_id is null
    and private.is_event_insider(event_id)
  );

create policy "Senders edit their event messages"
  on public.messages for update
  to authenticated
  using (sender_id = (select auth.uid()) and event_id is not null and private.is_event_insider(event_id))
  with check (sender_id = (select auth.uid()));

create policy "Hosts delete event messages"
  on public.messages for delete
  to authenticated
  using (event_id is not null and private.is_event_host(event_id));

grant insert (event_id) on public.messages to authenticated;

-- ── Reports ───────────────────────────────────────────────────────────

create function private.event_reports_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.created_at := now();
  if new.message_id is not null then
    select coalesce(new.reported_user_id, m.sender_id), coalesce(new.event_id, m.event_id)
    into new.reported_user_id, new.event_id
    from public.messages m where m.id = new.message_id;
  end if;
  if new.reported_user_id = new.reporter_id then
    raise exception 'You can''t report yourself' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger event_reports_before_insert
  before insert on public.event_reports
  for each row execute function private.event_reports_before_insert();

alter table public.event_reports enable row level security;

create policy "Reporters see their event reports"
  on public.event_reports for select
  to authenticated
  using (reporter_id = (select auth.uid()));

create policy "Users report events they can see, as themselves"
  on public.event_reports for insert
  to authenticated
  with check (
    reporter_id = (select auth.uid())
    and (event_id is null or private.can_see_event(event_id))
  );

revoke insert, update on public.event_reports from authenticated, anon;
grant insert (event_id, reported_user_id, message_id, reason, details) on public.event_reports to authenticated;

-- ── Grants ────────────────────────────────────────────────────────────

revoke execute on function
  private.is_event_host(uuid),
  private.my_event_status(uuid),
  private.can_see_event(uuid),
  private.is_event_insider(uuid),
  private.event_has_room(uuid),
  private.promote_waitlist(uuid),
  private.lock_event(uuid),
  private.events_before_write(),
  private.events_after_capacity_change(),
  private.event_reports_before_insert(),
  public.discover_events(
    double precision, double precision, double precision, double precision,
    timestamptz, timestamptz, public.event_kind[], text, timestamptz, uuid, integer
  ),
  public.rsvp_event(uuid, public.event_attendee_status),
  public.respond_to_event_request(uuid, uuid, boolean),
  public.remove_event_attendee(uuid, uuid)
from public, anon;

-- Policies and the view call these as the signed-in user.
grant execute on function
  private.is_event_host(uuid),
  private.my_event_status(uuid),
  private.can_see_event(uuid),
  private.is_event_insider(uuid),
  public.discover_events(
    double precision, double precision, double precision, double precision,
    timestamptz, timestamptz, public.event_kind[], text, timestamptz, uuid, integer
  ),
  public.rsvp_event(uuid, public.event_attendee_status),
  public.respond_to_event_request(uuid, uuid, boolean),
  public.remove_event_attendee(uuid, uuid)
to authenticated;

-- ── Realtime: RSVPs refresh the event page (postgres_changes applies the policy above) ──

alter publication supabase_realtime add table public.event_attendees;
