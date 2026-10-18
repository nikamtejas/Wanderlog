-- Tests for expense categories and conversion columns. Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(5);

insert into auth.users (id, email, aud, role, raw_user_meta_data)
values
  ('11111111-1111-4111-8111-111111111111', 'owner@expenses.test', 'authenticated', 'authenticated', '{}'),
  ('22222222-2222-4222-8222-222222222222', 'other@expenses.test', 'authenticated', 'authenticated', '{}');

update public.profiles set home_currency = 'EUR' where id = '11111111-1111-4111-8111-111111111111';

insert into public.trips (id, owner_id, title, start_date, visibility)
values ('aaaaaaaa-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'Trip', '2026-05-01', 'public');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"11111111-1111-4111-8111-111111111111","role":"authenticated"}', true);

select lives_ok(
  $$ insert into public.expenses (trip_id, category, amount, currency, home_currency, fx_rate, amount_home)
     values ('aaaaaaaa-0000-4000-8000-000000000001', 'visa', 50, 'USD', 'EUR', 0.88865, 44.43) $$,
  'owners can add a converted visa expense'
);

select throws_ok(
  $$ insert into public.expenses (trip_id, amount, currency, home_currency, fx_rate)
     values ('aaaaaaaa-0000-4000-8000-000000000001', 10, 'USD', 'EUR', 0.9) $$,
  '23514', null, 'a rate without a converted amount is rejected'
);

select lives_ok(
  $$ insert into public.expenses (trip_id, amount, currency, home_currency)
     values ('aaaaaaaa-0000-4000-8000-000000000001', 10, 'USD', 'EUR') $$,
  'an expense can be saved unconverted (no rate yet)'
);

select is(
  (select amount_home from public.expenses where currency = 'USD' and amount = 10),
  null, 'unconverted expenses keep amount_home empty'
);

-- ── As someone else (even though the trip is public) ──────────────────
select set_config('request.jwt.claims', '{"sub":"22222222-2222-4222-8222-222222222222","role":"authenticated"}', true);
select is_empty($$ select 1 from public.expenses $$, 'others cannot see expenses of a public trip');

select * from finish();
rollback;
