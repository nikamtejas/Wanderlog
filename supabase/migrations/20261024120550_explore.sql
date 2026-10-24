-- Explore: everyone's public trips, ranked by likes. "Trending" weighs recent likes more
-- (a like loses half its weight every 3 days), so a new trip can rise; "Top" is all-time.
--
-- Only what a stranger may see counts: public trips of public accounts, and of those only
-- steps that are public, published and outside the author's hidden zones (the same rule as
-- photo_should_be_public). Likes on anything else neither show nor count. Trips of people
-- I blocked, or who blocked me, never appear.

/** One page of Explore. p_sort: 'trending' (default) or 'top'. Offset paging, capped. */
create function public.explore_trips(
  p_sort text default 'trending',
  p_offset integer default 0,
  p_limit integer default 20
)
returns table (
  id uuid,
  title text,
  description text,
  start_date date,
  end_date date,
  owner_id uuid,
  owner_username text,
  owner_display_name text,
  owner_avatar_url text,
  step_count bigint,
  countries text[],
  like_count bigint,
  recent_like_count bigint,
  rank bigint,
  cover_id uuid,
  cover_object_key text,
  cover_width integer,
  cover_height integer
)
language sql
stable
security definer
set search_path = ''
as $$
  with open_steps as (
    select s.id, s.trip_id, s.country_code, s.created_at
    from public.steps s
    join public.trips t on t.id = s.trip_id
    where (select auth.uid()) is not null
      and t.visibility = 'public'
      and not private.is_private_profile(t.owner_id)
      and not private.is_private_profile(s.author_id)
      and not private.is_blocked_with(t.owner_id)
      and private.photo_should_be_public(t.id, s.id, null)
  ),
  trip_stats as (
    select
      os.trip_id,
      count(*) as step_count,
      coalesce(
        array_agg(distinct os.country_code order by os.country_code)
          filter (where os.country_code is not null),
        '{}'
      ) as countries,
      max(os.created_at) as last_step_at
    from open_steps os
    group by os.trip_id
  ),
  trip_likes as (
    select
      os.trip_id,
      count(*) as like_count,
      count(*) filter (where l.created_at > now() - interval '7 days') as recent_like_count,
      -- Half-life of 3 days (259200 seconds).
      sum(power(0.5, extract(epoch from (now() - l.created_at)) / 259200.0)) as heat
    from open_steps os
    join public.likes l on l.step_id = os.id
    group by os.trip_id
  ),
  ranked as (
    select
      t.id,
      t.title,
      t.description,
      t.start_date,
      t.end_date,
      t.owner_id,
      p.username,
      p.display_name,
      p.avatar_url,
      ts.step_count,
      ts.countries,
      coalesce(tl.like_count, 0) as like_count,
      coalesce(tl.recent_like_count, 0) as recent_like_count,
      row_number() over (
        order by
          case when p_sort = 'top' then coalesce(tl.like_count, 0) end desc nulls last,
          case when p_sort = 'top' then null else coalesce(tl.heat, 0) end desc nulls last,
          ts.last_step_at desc,
          t.id
      ) as rank
    from trip_stats ts
    join public.trips t on t.id = ts.trip_id
    join public.profiles p on p.id = t.owner_id
    left join trip_likes tl on tl.trip_id = t.id
  )
  select
    r.id,
    r.title,
    r.description,
    r.start_date,
    r.end_date,
    r.owner_id,
    r.username,
    r.display_name,
    r.avatar_url,
    r.step_count,
    r.countries,
    r.like_count,
    r.recent_like_count,
    r.rank,
    cover.id,
    cover.object_key,
    cover.width,
    cover.height
  from ranked r
  -- The cover: the first photo a stranger may see (diary photos are private, so never).
  left join lateral (
    select m.id, m.object_key, m.width, m.height
    from public.media m
    where m.trip_id = r.id
      and m.kind = 'photo'
      and m.object_key is not null
      and not private.is_private_profile(m.owner_id)
      and private.photo_should_be_public(m.trip_id, m.step_id, m.visibility)
    order by m.taken_at nulls last, m.created_at
    limit 1
  ) cover on true
  where r.rank > least(greatest(coalesce(p_offset, 0), 0), 500)
    and r.rank <= least(greatest(coalesce(p_offset, 0), 0), 500)
      + least(greatest(coalesce(p_limit, 20), 1), 30)
  order by r.rank;
$$;

-- ── Grants ────────────────────────────────────────────────────────────

revoke execute on function public.explore_trips(text, integer, integer) from public, anon;
grant execute on function public.explore_trips(text, integer, integer) to authenticated;
