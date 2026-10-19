-- AI writing assistant: daily limits per user, so we stay inside the providers' free tiers.
-- Free users write with Groq, Premium users with Gemini (the ai-write function picks).

create table public.ai_usage (
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- UTC day; limits reset at midnight UTC.
  day date not null default (now() at time zone 'utc')::date,
  count integer not null default 0 check (count >= 0),
  primary key (user_id, day)
);

create index ai_usage_day_idx on public.ai_usage (day);

alter table public.ai_usage enable row level security;

create policy "Users can read their own AI usage"
  on public.ai_usage for select
  to authenticated
  using (user_id = (select auth.uid()));

-- No insert/update/delete policies: counts only change through the functions below.

-- 'free' for everyone until Premium exists (V5). Then this checks the user's subscription,
-- and nothing else (app or ai-write) has to change.
create function private.ai_tier(p_user_id uuid)
returns text
language sql
stable
set search_path = ''
as $$
  select 'free'::text;
$$;

-- Daily limits. One place to tune them.
create function private.ai_daily_limit(p_tier text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_tier when 'premium' then 50 else 5 end;
$$;

-- All free users together, to stay inside the free provider's daily cap.
create function private.ai_free_daily_cap()
returns integer
language sql
immutable
set search_path = ''
as $$
  select 200;
$$;

-- Uses one AI request for the caller. Returns
--   { ok: true, tier, limit, remaining }  or  { ok: false, reason: 'user_limit' | 'busy', tier, limit }.
-- Callers can only spend their own credits, never reset them.
create function public.claim_ai_credit()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  today date := (now() at time zone 'utc')::date;
  tier text;
  daily_limit integer;
  used integer;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  tier := private.ai_tier(uid);
  daily_limit := private.ai_daily_limit(tier);

  if tier = 'free' and (
    select coalesce(sum(u.count), 0) from public.ai_usage u where u.day = today
  ) >= private.ai_free_daily_cap() then
    return jsonb_build_object('ok', false, 'reason', 'busy', 'tier', tier, 'limit', daily_limit);
  end if;

  -- The row lock from the upsert makes concurrent requests count one after another.
  insert into public.ai_usage as u (user_id, day, count)
  values (uid, today, 1)
  on conflict (user_id, day) do update
    set count = u.count + 1
    where u.count < daily_limit
  returning u.count into used;

  if used is null then
    return jsonb_build_object('ok', false, 'reason', 'user_limit', 'tier', tier, 'limit', daily_limit);
  end if;

  return jsonb_build_object(
    'ok', true, 'tier', tier, 'limit', daily_limit, 'remaining', daily_limit - used
  );
end;
$$;

revoke execute on function public.claim_ai_credit() from public, anon;
grant execute on function public.claim_ai_credit() to authenticated;

-- Gives a credit back when the AI provider failed. Only the ai-write function (service role)
-- may call it; users could otherwise refund themselves forever.
create function public.refund_ai_credit(p_user_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.ai_usage
  set count = count - 1
  where user_id = p_user_id
    and day = (now() at time zone 'utc')::date
    and count > 0;
$$;

revoke execute on function public.refund_ai_credit(uuid) from public, anon, authenticated;
grant execute on function public.refund_ai_credit(uuid) to service_role;
