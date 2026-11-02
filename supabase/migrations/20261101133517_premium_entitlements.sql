-- Wanderlog Premium (T-5.1). RevenueCat is the source of truth for subscriptions; the
-- revenuecat-webhook Edge Function copies each user's current state here. Everything that
-- checks Premium on the server (RLS, ai-write) goes through private.is_premium().

create table public.entitlements (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  -- RevenueCat product, e.g. 'wanderlog_premium_yearly'.
  product_id text not null,
  store text not null,
  -- 'trial' | 'intro' | 'normal' | 'prepaid' (RevenueCat period types).
  period_type text not null,
  -- null = never expires (lifetime or promotional).
  expires_at timestamptz,
  -- false once the user turned off auto-renew; Premium still lasts until expires_at.
  will_renew boolean not null default true,
  billing_issue boolean not null default false,
  synced_at timestamptz not null default now()
);

create index entitlements_expires_at_idx on public.entitlements (expires_at);

alter table public.entitlements enable row level security;

create policy "Users can read their own entitlement"
  on public.entitlements for select
  to authenticated
  using (user_id = (select auth.uid()));

-- No insert/update/delete policies: only the webhook (service role) writes here.
revoke all on public.entitlements from anon, authenticated;
grant select on public.entitlements to authenticated;
grant all on public.entitlements to service_role;

-- The one Premium check for RLS and functions.
create function private.is_premium(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.entitlements e
    where e.user_id = p_user_id
      and (e.expires_at is null or e.expires_at > now())
  );
$$;

revoke execute on function private.is_premium(uuid) from public, anon;
grant execute on function private.is_premium(uuid) to authenticated, service_role;

-- AI tier now follows the subscription (ai_usage migration left this hook for V5).
create or replace function private.ai_tier(p_user_id uuid)
returns text
language sql
stable
set search_path = ''
as $$
  select case when private.is_premium(p_user_id) then 'premium' else 'free' end;
$$;
