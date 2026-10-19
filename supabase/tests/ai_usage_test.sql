-- Tests for AI daily limits. Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(9);

insert into auth.users (id, email, aud, role, raw_user_meta_data)
values
  ('11111111-1111-4111-8111-111111111111', 'writer@ai.test', 'authenticated', 'authenticated', '{}'),
  ('22222222-2222-4222-8222-222222222222', 'other@ai.test', 'authenticated', 'authenticated', '{}');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

select is(
  public.claim_ai_credit() ->> 'remaining', '4', 'a free user gets 5 a day: 4 left after the first'
);
select public.claim_ai_credit();
select public.claim_ai_credit();
select public.claim_ai_credit();
select is(public.claim_ai_credit() ->> 'remaining', '0', 'the fifth request uses the last one');
select is(
  public.claim_ai_credit() ->> 'reason', 'user_limit', 'the sixth request is refused'
);
select is(
  (select count from public.ai_usage where user_id = '11111111-1111-4111-8111-111111111111'),
  5, 'refused requests are not counted'
);

select throws_ok(
  $$ select public.refund_ai_credit('11111111-1111-4111-8111-111111111111') $$,
  '42501', null, 'users cannot refund their own credits'
);
update public.ai_usage set count = 0;
select is(
  (select count from public.ai_usage where user_id = '11111111-1111-4111-8111-111111111111'),
  5, 'users cannot reset their count directly'
);

-- ── Someone else ──────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
select is_empty($$ select 1 from public.ai_usage $$, 'others cannot see my usage');
select is(public.claim_ai_credit() ->> 'ok', 'true', 'each user has their own limit');

-- ── The ai-write function refunds after a provider error ──────────────
reset role;
set local role service_role;
select public.refund_ai_credit('11111111-1111-4111-8111-111111111111');
reset role;
select is(
  (select count from public.ai_usage where user_id = '11111111-1111-4111-8111-111111111111'),
  4, 'the service role can give a credit back'
);

select * from finish();
rollback;
