-- P-3.3: share links. The trip owner creates a revocable link; anyone with it (signed in or
-- not) sees the trip as a stranger would: only a public trip of an open account, its public
-- steps after publish_after and outside hidden zones, blurred to each step's
-- location_precision, photos already in media-public, and (if the owner allows it) expenses
-- marked public. Everything is checked live on each view, so a later privacy change wins.

create table public.share_links (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  token text not null unique default encode(extensions.gen_random_bytes(12), 'hex'),
  created_by uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  -- Off by default: the link shows public expenses only when the owner turns this on.
  show_expenses boolean not null default false,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

-- One live link per trip; revoked links stay for the record.
create unique index share_links_one_active_idx on public.share_links (trip_id) where revoked_at is null;
create index share_links_trip_idx on public.share_links (trip_id, created_at desc);

-- ── Rules ─────────────────────────────────────────────────────────────

-- Only a trip strangers may see can be shared, and a revoked link stays revoked.
create function private.share_links_before_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if not exists (
      select 1 from public.trips t
      where t.id = new.trip_id
        and t.visibility = 'public'
        and not private.is_private_profile(t.owner_id)
    ) then
      raise exception 'Only public trips of open accounts can be shared' using errcode = '42501';
    end if;
    new.created_at := now();
    new.revoked_at := null;
  elsif old.revoked_at is not null then
    raise exception 'This link was revoked' using errcode = '23514';
  elsif new.revoked_at is not null then
    new.revoked_at := now();
  end if;
  return new;
end;
$$;

create trigger share_links_before_write
  before insert or update on public.share_links
  for each row execute function private.share_links_before_write();

alter table public.share_links enable row level security;

create policy "Trip owners see their share links"
  on public.share_links for select
  to authenticated
  using (private.is_trip_owner(trip_id));

create policy "Trip owners create share links"
  on public.share_links for insert
  to authenticated
  with check (private.is_trip_owner(trip_id) and created_by = (select auth.uid()));

create policy "Trip owners change or revoke share links"
  on public.share_links for update
  to authenticated
  using (private.is_trip_owner(trip_id))
  with check (private.is_trip_owner(trip_id));

revoke insert, update, delete on public.share_links from authenticated, anon;
grant insert (trip_id, show_expenses) on public.share_links to authenticated;
grant update (show_expenses, revoked_at) on public.share_links to authenticated;

-- ── Stranger's view of a place ────────────────────────────────────────

-- Same blurring as shared_steps for someone who isn't the author: exact, nearest city
-- (or a ~50 km grid point), the country's label point, or nothing.
create function private.public_place(
  p_location extensions.geography,
  p_precision public.location_precision,
  p_country_code char(2),
  p_place_name text
)
returns table (location extensions.geography, place_name text, country_code char(2))
language sql
stable
security definer
set search_path = ''
as $$
  select
    case
      when p_precision = 'exact' then p_location
      when p_precision = 'city' then coalesce(
        city.location,
        extensions.st_snaptogrid(p_location::extensions.geometry, 0.5)::extensions.geography
      )
      when p_precision = 'country' then country.label_point
    end,
    case
      when p_precision = 'exact' then p_place_name
      when p_precision = 'city' then coalesce(city.name, country.name)
      when p_precision = 'country' then country.name
    end,
    case when p_precision <> 'hidden' then p_country_code end
  from (select 1) one
  left join lateral (
    select p.name, p.location
    from private.places p
    where p_precision = 'city' and extensions.st_dwithin(p.location, p_location, 50000)
    order by p.location operator(extensions.<->) p_location
    limit 1
  ) city on true
  left join private.countries country
    on country.code = p_country_code and p_precision in ('city', 'country');
$$;

-- ── The share page ────────────────────────────────────────────────────

/**
 * Everything the share page shows, as one document, or null when the link is unknown,
 * revoked, or the trip is no longer public. Callable without signing in.
 */
create function public.share_trip(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with link as (
    select l.trip_id, l.show_expenses, t.owner_id
    from public.share_links l
    join public.trips t on t.id = l.trip_id
    where l.token = p_token
      and l.revoked_at is null
      and t.visibility = 'public'
      and not private.is_private_profile(t.owner_id)
  ),
  -- Group members' content shows only when their own account is open too.
  visible_steps as (
    select
      s.id,
      s.trip_day_id,
      s.title,
      s.story,
      s.arrived_at,
      s.departed_at,
      pl.location,
      pl.place_name,
      pl.country_code
    from link
    join public.steps s on s.trip_id = link.trip_id
    cross join lateral private.public_place(
      s.location, s.location_precision, s.country_code, s.place_name
    ) pl
    where coalesce(s.visibility, 'public') = 'public'
      and (s.author_id = link.owner_id or not private.is_private_profile(s.author_id))
      and (s.publish_after is null or s.publish_after <= now())
      and not private.in_hidden_zone(s.author_id, s.location)
    order by s.arrived_at, s.id
    limit 500
  ),
  -- Only files already in media-public (EXIF stripped), and only while they're still public.
  visible_photos as (
    select m.id, m.step_id, m.object_key, m.width, m.height, m.caption, m.taken_at
    from link
    join public.media m on m.trip_id = link.trip_id
    where m.bucket = 'public'
      and m.kind = 'photo'
      and m.object_key is not null
      and coalesce(m.visibility, 'public') = 'public'
      and (m.owner_id = link.owner_id or not private.is_private_profile(m.owner_id))
      and (m.step_id is null or m.step_id in (select vs.id from visible_steps vs))
    order by m.taken_at nulls last, m.created_at
    limit 200
  ),
  visible_expenses as (
    select e.id, e.category, e.amount, e.currency, e.amount_home, e.home_currency, e.note, e.spent_at
    from link
    join public.expenses e on e.trip_id = link.trip_id
    where link.show_expenses
      and e.visibility = 'public'
      and (e.payer_id = link.owner_id or not private.is_private_profile(e.payer_id))
      and (e.step_id is null or e.step_id in (select vs.id from visible_steps vs))
    order by e.spent_at, e.id
    limit 300
  )
  select jsonb_build_object(
    'trip', jsonb_build_object(
      'id', t.id,
      'title', t.title,
      'description', t.description,
      'start_date', t.start_date,
      'end_date', t.end_date
    ),
    'owner', jsonb_build_object(
      'username', p.username,
      'display_name', p.display_name,
      'avatar_url', p.avatar_url
    ),
    'days', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', d.id, 'day_number', d.day_number, 'date', d.date, 'title', d.title
      ) order by d.day_number)
      from public.trip_days d
      where d.trip_id = t.id
    ), '[]'::jsonb),
    'steps', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', vs.id,
        'trip_day_id', vs.trip_day_id,
        'title', vs.title,
        'story', vs.story,
        'arrived_at', vs.arrived_at,
        'departed_at', vs.departed_at,
        'place_name', vs.place_name,
        'country_code', vs.country_code,
        'lat', extensions.st_y(vs.location::extensions.geometry),
        'lng', extensions.st_x(vs.location::extensions.geometry)
      ) order by vs.arrived_at, vs.id)
      from visible_steps vs
    ), '[]'::jsonb),
    'photos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', vp.id,
        'step_id', vp.step_id,
        'object_key', vp.object_key,
        'width', vp.width,
        'height', vp.height,
        'caption', vp.caption
      ) order by vp.taken_at nulls last)
      from visible_photos vp
    ), '[]'::jsonb),
    'expenses', case when link.show_expenses then coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', ve.id,
        'category', ve.category,
        'amount', ve.amount,
        'currency', ve.currency,
        'amount_home', ve.amount_home,
        'home_currency', ve.home_currency,
        'note', ve.note,
        'spent_at', ve.spent_at
      ) order by ve.spent_at, ve.id)
      from visible_expenses ve
    ), '[]'::jsonb) end
  )
  from link
  join public.trips t on t.id = link.trip_id
  join public.profiles p on p.id = t.owner_id;
$$;

-- ── Grants ────────────────────────────────────────────────────────────

revoke execute on function
  private.public_place(extensions.geography, public.location_precision, char, text),
  public.share_trip(text)
from public;

grant execute on function public.share_trip(text) to anon, authenticated;
