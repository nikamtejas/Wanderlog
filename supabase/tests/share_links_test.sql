-- Share link tests (P-3.3): only owners create and revoke links, only public trips of open
-- accounts can be shared, and a signed-out viewer sees exactly what a stranger may see.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(24);

-- ── Setup (as postgres) ───────────────────────────────────────────────
-- A: open account, owns the trips. B: another user. P: private account.
insert into auth.users (id, email, aud, role, raw_user_meta_data)
values
  ('aaaaaaaa-1111-4111-8111-111111111111', 'a@share.test', 'authenticated', 'authenticated', '{}'),
  ('bbbbbbbb-2222-4222-8222-222222222222', 'b@share.test', 'authenticated', 'authenticated', '{}'),
  ('dddddddd-4444-4444-8444-444444444444', 'p@share.test', 'authenticated', 'authenticated', '{}');

update public.profiles set is_private = true where id = 'dddddddd-4444-4444-8444-444444444444';

insert into public.trips (id, owner_id, title, start_date, visibility)
values
  ('f0000000-0000-4000-8000-000000000001', 'aaaaaaaa-1111-4111-8111-111111111111', 'France', '2026-05-01', 'public'),
  ('f0000000-0000-4000-8000-000000000002', 'aaaaaaaa-1111-4111-8111-111111111111', 'Friends only', '2026-05-01', 'followers'),
  ('f0000000-0000-4000-8000-000000000003', 'dddddddd-4444-4444-8444-444444444444', 'P public', '2026-05-01', 'public');

-- A's home, kept out of everything.
insert into public.hidden_zones (owner_id, name, center, radius_m)
values ('aaaaaaaa-1111-4111-8111-111111111111', 'Home', 'SRID=4326;POINT(5.0 45.0)', 1000);

-- 1 exact, 2 city, 3 hidden precision, 4 followers-only, 5 delayed, 6 in the hidden zone.
insert into public.steps (id, trip_id, author_id, title, place_name, country_code, location, location_precision, visibility, publish_after, arrived_at)
values
  ('f1000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000001', 'aaaaaaaa-1111-4111-8111-111111111111',
   'Eiffel', 'Champ de Mars 5', 'FR', 'SRID=4326;POINT(2.2945 48.8584)', 'exact', null, null, '2026-05-01 10:00+00'),
  ('f1000000-0000-4000-8000-000000000002', 'f0000000-0000-4000-8000-000000000001', 'aaaaaaaa-1111-4111-8111-111111111111',
   'Lunch', 'Rue Secrète 12', 'FR', 'SRID=4326;POINT(4.8357 45.7640)', 'city', null, null, '2026-05-02 10:00+00'),
  ('f1000000-0000-4000-8000-000000000003', 'f0000000-0000-4000-8000-000000000001', 'aaaaaaaa-1111-4111-8111-111111111111',
   'Nowhere', 'Hut', 'FR', 'SRID=4326;POINT(6.86 45.83)', 'hidden', null, null, '2026-05-03 10:00+00'),
  ('f1000000-0000-4000-8000-000000000004', 'f0000000-0000-4000-8000-000000000001', 'aaaaaaaa-1111-4111-8111-111111111111',
   'Friends', 'Bar', 'FR', 'SRID=4326;POINT(5.37 43.29)', 'exact', 'followers', null, '2026-05-04 10:00+00'),
  ('f1000000-0000-4000-8000-000000000005', 'f0000000-0000-4000-8000-000000000001', 'aaaaaaaa-1111-4111-8111-111111111111',
   'Later', 'Beach', 'FR', 'SRID=4326;POINT(7.26 43.70)', 'exact', null, now() + interval '1 day', '2026-05-05 10:00+00'),
  ('f1000000-0000-4000-8000-000000000006', 'f0000000-0000-4000-8000-000000000001', 'aaaaaaaa-1111-4111-8111-111111111111',
   'Home', 'My street', 'FR', 'SRID=4326;POINT(5.0 45.0)', 'exact', null, null, '2026-05-06 10:00+00');

insert into public.media (id, owner_id, trip_id, step_id, kind, bucket, object_key, visibility)
values
  ('ab000000-0000-4000-8000-000000000001', 'aaaaaaaa-1111-4111-8111-111111111111', 'f0000000-0000-4000-8000-000000000001',
   'f1000000-0000-4000-8000-000000000001', 'photo', 'public', 'aaaaaaaa-1111-4111-8111-111111111111/f0000000-0000-4000-8000-000000000001/public-photo', null),
  ('ab000000-0000-4000-8000-000000000002', 'aaaaaaaa-1111-4111-8111-111111111111', 'f0000000-0000-4000-8000-000000000001',
   'f1000000-0000-4000-8000-000000000001', 'photo', 'private', 'aaaaaaaa-1111-4111-8111-111111111111/f0000000-0000-4000-8000-000000000001/private-photo', 'private'),
  ('ab000000-0000-4000-8000-000000000003', 'aaaaaaaa-1111-4111-8111-111111111111', 'f0000000-0000-4000-8000-000000000001',
   'f1000000-0000-4000-8000-000000000004', 'photo', 'public', 'aaaaaaaa-1111-4111-8111-111111111111/f0000000-0000-4000-8000-000000000001/friends-photo', null);

insert into public.expenses (id, trip_id, payer_id, amount, currency, home_currency, note, visibility)
values
  ('ee000000-0000-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000001', 'aaaaaaaa-1111-4111-8111-111111111111',
   12, 'EUR', 'EUR', 'Croissants', 'public'),
  ('ee000000-0000-4000-8000-000000000002', 'f0000000-0000-4000-8000-000000000001', 'aaaaaaaa-1111-4111-8111-111111111111',
   900, 'EUR', 'EUR', 'Rent', 'private');

set local role authenticated;

-- ── Creating links ────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-2222-4222-8222-222222222222","role":"authenticated"}', true);

select throws_ok(
  $$ insert into public.share_links (trip_id) values ('f0000000-0000-4000-8000-000000000001') $$,
  '42501', null,
  'nobody can share someone else''s trip'
);

select set_config('request.jwt.claims', '{"sub":"dddddddd-4444-4444-8444-444444444444","role":"authenticated"}', true);

select throws_ok(
  $$ insert into public.share_links (trip_id) values ('f0000000-0000-4000-8000-000000000003') $$,
  '42501', null,
  'a private account cannot share its trips publicly'
);

select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-1111-4111-8111-111111111111","role":"authenticated"}', true);

select throws_ok(
  $$ insert into public.share_links (trip_id) values ('f0000000-0000-4000-8000-000000000002') $$,
  '42501', null,
  'a followers-only trip cannot be shared publicly'
);

select lives_ok(
  $$ insert into public.share_links (trip_id) values ('f0000000-0000-4000-8000-000000000001') $$,
  'the owner shares a public trip'
);

select throws_ok(
  $$ insert into public.share_links (trip_id) values ('f0000000-0000-4000-8000-000000000001') $$,
  '23505', null,
  'one live link per trip'
);

select throws_ok(
  $$ insert into public.share_links (trip_id, token) values ('f0000000-0000-4000-8000-000000000001', 'guessable') $$,
  '42501', null,
  'the app cannot pick its own token'
);

select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-2222-4222-8222-222222222222","role":"authenticated"}', true);
select is_empty($$ select token from public.share_links $$, 'other users cannot list share tokens');

-- ── A signed-out viewer ───────────────────────────────────────────────
reset role;
create temporary table share_doc on commit drop as
select public.share_trip((select token from public.share_links limit 1)) as doc;
grant select on share_doc to anon;
create temporary table share_token on commit drop as select token from public.share_links limit 1;
grant select on share_token to anon;

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select is_empty($$ select token from public.share_links $$, 'signed-out viewers cannot list share links');

select is(
  (select public.share_trip((select token from share_token)) ->'trip'->>'title'),
  'France',
  'anyone with the link sees the trip without signing in'
);

select is(public.share_trip('not-a-token'), null, 'an unknown token shows nothing');

select results_eq(
  $$ select s->>'title' from share_doc, jsonb_array_elements(doc->'steps') s $$,
  $$ values ('Eiffel'), ('Lunch'), ('Nowhere') $$,
  'only public, published steps outside hidden zones, in order'
);

select is(
  (select s->>'place_name' from share_doc, jsonb_array_elements(doc->'steps') s where s->>'title' = 'Eiffel'),
  'Champ de Mars 5',
  'exact steps keep their place'
);

select isnt(
  (select s->>'place_name' from share_doc, jsonb_array_elements(doc->'steps') s where s->>'title' = 'Lunch'),
  'Rue Secrète 12',
  'city steps never show the exact place'
);

select ok(
  (select abs((s->>'lat')::float - 45.7640) > 0.001 or abs((s->>'lng')::float - 4.8357) > 0.001
   from share_doc, jsonb_array_elements(doc->'steps') s where s->>'title' = 'Lunch'),
  'city steps never show the exact point'
);

select results_eq(
  $$ select s->'lat', s->'place_name', s->'country_code'
     from share_doc, jsonb_array_elements(doc->'steps') s where s->>'title' = 'Nowhere' $$,
  $$ values ('null'::jsonb, 'null'::jsonb, 'null'::jsonb) $$,
  'hidden-location steps show no place at all'
);

select results_eq(
  $$ select p->>'object_key' from share_doc, jsonb_array_elements(doc->'photos') p $$,
  $$ values ('aaaaaaaa-1111-4111-8111-111111111111/f0000000-0000-4000-8000-000000000001/public-photo') $$,
  'only media-public photos of visible steps'
);

select is((select doc->'expenses' from share_doc), 'null'::jsonb, 'expenses stay off unless the owner allows them');

-- ── Expenses, revoking, privacy changes ───────────────────────────────
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-1111-4111-8111-111111111111","role":"authenticated"}', true);
update public.share_links set show_expenses = true;

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);

select results_eq(
  $$ select e->>'note' from jsonb_array_elements(public.share_trip((select token from share_token))->'expenses') e $$,
  $$ values ('Croissants') $$,
  'with expenses on, only public expenses show'
);

reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-1111-4111-8111-111111111111","role":"authenticated"}', true);
update public.trips set visibility = 'followers' where id = 'f0000000-0000-4000-8000-000000000001';

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is(public.share_trip((select token from share_token)), null, 'a trip made non-public stops showing at once');

reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-1111-4111-8111-111111111111","role":"authenticated"}', true);
update public.trips set visibility = 'public' where id = 'f0000000-0000-4000-8000-000000000001';
update public.profiles set is_private = true where id = 'aaaaaaaa-1111-4111-8111-111111111111';

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is(public.share_trip((select token from share_token)), null, 'making the account private closes its links');

reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-1111-4111-8111-111111111111","role":"authenticated"}', true);
update public.profiles set is_private = false where id = 'aaaaaaaa-1111-4111-8111-111111111111';
update public.share_links set revoked_at = '2000-01-01';

select ok(
  (select revoked_at > now() - interval '1 minute' from public.share_links),
  'revoking stamps the real time, whatever the app sends'
);

select throws_ok(
  $$ update public.share_links set revoked_at = null $$,
  '23514', null,
  'a revoked link stays revoked'
);

select lives_ok(
  $$ insert into public.share_links (trip_id) values ('f0000000-0000-4000-8000-000000000001') $$,
  'after revoking, the owner can make a new link'
);

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is(public.share_trip((select token from share_token)), null, 'a revoked link shows nothing');

select * from finish();
rollback;
