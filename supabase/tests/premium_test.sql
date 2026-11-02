-- Tests for Premium entitlements. Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(11);

insert into auth.users (id, email, aud, role, raw_user_meta_data)
values
  ('11111111-1111-4111-8111-111111111111', 'premium@premium.test', 'authenticated', 'authenticated', '{}'),
  ('22222222-2222-4222-8222-222222222222', 'free@premium.test', 'authenticated', 'authenticated', '{}'),
  ('33333333-3333-4333-8333-333333333333', 'lapsed@premium.test', 'authenticated', 'authenticated', '{}');

-- ── The webhook (service role) writes entitlements ────────────────────
set local role service_role;
insert into public.entitlements (user_id, product_id, store, period_type, expires_at)
values
  ('11111111-1111-4111-8111-111111111111', 'wanderlog_premium_yearly', 'app_store', 'trial', now() + interval '7 days'),
  ('33333333-3333-4333-8333-333333333333', 'wanderlog_premium_monthly', 'play_store', 'normal', now() - interval '1 day');
reset role;

select ok(private.is_premium('11111111-1111-4111-8111-111111111111'), 'an active trial is Premium');
select ok(not private.is_premium('22222222-2222-4222-8222-222222222222'), 'no entitlement is not Premium');
select ok(not private.is_premium('33333333-3333-4333-8333-333333333333'), 'an expired subscription is not Premium');

update public.entitlements set expires_at = null
where user_id = '33333333-3333-4333-8333-333333333333';
select ok(private.is_premium('33333333-3333-4333-8333-333333333333'), 'no expiry (lifetime) is Premium');
update public.entitlements set expires_at = now() - interval '1 day'
where user_id = '33333333-3333-4333-8333-333333333333';

-- ── AI tier follows the subscription ──────────────────────────────────
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);
select is(public.claim_ai_credit() ->> 'tier', 'premium', 'Premium users get the Premium AI tier');
select is(
  (select count(*)::int from public.entitlements), 1, 'users see only their own entitlement'
);

-- ── Users cannot grant themselves Premium ─────────────────────────────
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
select is(public.claim_ai_credit() ->> 'tier', 'free', 'free users stay on the free tier');
select is_empty($$ select 1 from public.entitlements $$, 'others cannot see my entitlement');
select throws_ok(
  $$ insert into public.entitlements (user_id, product_id, store, period_type)
     values ('22222222-2222-4222-8222-222222222222', 'x', 'app_store', 'normal') $$,
  '42501', null, 'users cannot insert an entitlement'
);

select set_config('request.jwt.claims', '{"sub":"33333333-3333-4333-8333-333333333333","role":"authenticated"}', true);
select throws_ok(
  $$ update public.entitlements set expires_at = null $$,
  '42501', null, 'users cannot extend their own entitlement'
);
reset role;
select ok(
  not private.is_premium('33333333-3333-4333-8333-333333333333'), 'the lapsed user is still not Premium'
);

select * from finish();
rollback;
