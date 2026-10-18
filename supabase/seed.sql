-- Local development data only. Never run against a hosted project.
-- Test logins (password for both: password123):
--   alice@wanderlog.test  owns the sample trip "Lisbon to Porto" (public)
--   bob@wanderlog.test    second user, for checking what others can see

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
values
  (
    '00000000-0000-0000-0000-000000000000', 'a11ce000-0000-4000-8000-000000000001',
    'authenticated', 'authenticated', 'alice@wanderlog.test',
    extensions.crypt('password123', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', '{"display_name":"Alice"}', now(), now(),
    '', '', '', ''
  ),
  (
    '00000000-0000-0000-0000-000000000000', 'b0b00000-0000-4000-8000-000000000002',
    'authenticated', 'authenticated', 'bob@wanderlog.test',
    extensions.crypt('password123', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}', '{"display_name":"Bob"}', now(), now(),
    '', '', '', ''
  );

insert into auth.identities (
  id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
)
select gen_random_uuid(), u.id, u.id::text,
  jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
  'email', now(), now(), now()
from auth.users u
where u.email in ('alice@wanderlog.test', 'bob@wanderlog.test');

-- Profiles were created by the on_auth_user_created trigger.
update public.profiles set username = 'alice', bio = 'Slow travel, good coffee.'
where id = 'a11ce000-0000-4000-8000-000000000001';
update public.profiles set username = 'bob'
where id = 'b0b00000-0000-4000-8000-000000000002';

insert into public.trips (id, owner_id, title, description, start_date, end_date, visibility)
values (
  '7a1b0000-0000-4000-8000-000000000001', 'a11ce000-0000-4000-8000-000000000001',
  'Lisbon to Porto', 'Three days up the Portuguese coast by train.',
  '2026-05-01', '2026-05-03', 'public'
);

insert into public.trip_days (id, trip_id, day_number, date, title)
values
  ('da000000-0000-4000-8000-000000000001', '7a1b0000-0000-4000-8000-000000000001', 1, '2026-05-01', 'Lisbon'),
  ('da000000-0000-4000-8000-000000000002', '7a1b0000-0000-4000-8000-000000000001', 2, '2026-05-02', 'Sintra and Coimbra'),
  ('da000000-0000-4000-8000-000000000003', '7a1b0000-0000-4000-8000-000000000001', 3, '2026-05-03', 'Porto');

-- Points are (longitude latitude).
insert into public.steps (
  id, trip_id, trip_day_id, author_id, title, story, location, place_name, country_code,
  arrived_at, departed_at, location_precision
)
values
  ('57e90000-0000-4000-8000-000000000001', '7a1b0000-0000-4000-8000-000000000001',
   'da000000-0000-4000-8000-000000000001', 'a11ce000-0000-4000-8000-000000000001',
   'Alfama', 'Got lost in the alleys and found the best pastel de nata.',
   'SRID=4326;POINT(-9.1300 38.7114)', 'Alfama, Lisbon', 'PT',
   '2026-05-01 09:30+01', '2026-05-01 13:00+01', 'exact'),
  ('57e90000-0000-4000-8000-000000000002', '7a1b0000-0000-4000-8000-000000000001',
   'da000000-0000-4000-8000-000000000001', 'a11ce000-0000-4000-8000-000000000001',
   'Belém', 'Tower, monastery, and too many custard tarts.',
   'SRID=4326;POINT(-9.2160 38.6916)', 'Belém, Lisbon', 'PT',
   '2026-05-01 14:30+01', '2026-05-01 18:00+01', 'exact'),
  ('57e90000-0000-4000-8000-000000000003', '7a1b0000-0000-4000-8000-000000000001',
   'da000000-0000-4000-8000-000000000002', 'a11ce000-0000-4000-8000-000000000001',
   'Sintra', 'Pena Palace in the fog.',
   'SRID=4326;POINT(-9.3905 38.7876)', 'Sintra', 'PT',
   '2026-05-02 09:00+01', '2026-05-02 13:30+01', 'exact'),
  ('57e90000-0000-4000-8000-000000000004', '7a1b0000-0000-4000-8000-000000000001',
   'da000000-0000-4000-8000-000000000002', 'a11ce000-0000-4000-8000-000000000001',
   'Coimbra', 'Old university library, no photos allowed.',
   'SRID=4326;POINT(-8.4103 40.2033)', 'Coimbra', 'PT',
   '2026-05-02 17:00+01', '2026-05-02 21:00+01', 'city'),
  ('57e90000-0000-4000-8000-000000000005', '7a1b0000-0000-4000-8000-000000000001',
   'da000000-0000-4000-8000-000000000003', 'a11ce000-0000-4000-8000-000000000001',
   'Ribeira', 'Sunset over the Douro.',
   'SRID=4326;POINT(-8.6110 41.1406)', 'Ribeira, Porto', 'PT',
   '2026-05-03 11:00+01', null, 'exact');

insert into public.route_points (trip_id, user_id, location, recorded_at, accuracy_m)
values
  ('7a1b0000-0000-4000-8000-000000000001', 'a11ce000-0000-4000-8000-000000000001', 'SRID=4326;POINT(-9.1300 38.7114)', '2026-05-01 09:30+01', 8),
  ('7a1b0000-0000-4000-8000-000000000001', 'a11ce000-0000-4000-8000-000000000001', 'SRID=4326;POINT(-9.1730 38.7000)', '2026-05-01 14:00+01', 12),
  ('7a1b0000-0000-4000-8000-000000000001', 'a11ce000-0000-4000-8000-000000000001', 'SRID=4326;POINT(-9.2160 38.6916)', '2026-05-01 14:30+01', 6),
  ('7a1b0000-0000-4000-8000-000000000001', 'a11ce000-0000-4000-8000-000000000001', 'SRID=4326;POINT(-9.3905 38.7876)', '2026-05-02 09:00+01', 10),
  ('7a1b0000-0000-4000-8000-000000000001', 'a11ce000-0000-4000-8000-000000000001', 'SRID=4326;POINT(-8.8800 39.5000)', '2026-05-02 15:00+01', 25),
  ('7a1b0000-0000-4000-8000-000000000001', 'a11ce000-0000-4000-8000-000000000001', 'SRID=4326;POINT(-8.4103 40.2033)', '2026-05-02 17:00+01', 9),
  ('7a1b0000-0000-4000-8000-000000000001', 'a11ce000-0000-4000-8000-000000000001', 'SRID=4326;POINT(-8.6110 41.1406)', '2026-05-03 11:00+01', 7);

-- Alice's home currency is INR (the default); the EUR→INR rate here is illustrative.
insert into public.expenses (
  trip_id, trip_day_id, step_id, payer_id, amount, currency, amount_home, fx_rate,
  category, note, spent_at
)
values
  ('7a1b0000-0000-4000-8000-000000000001', 'da000000-0000-4000-8000-000000000001',
   '57e90000-0000-4000-8000-000000000001', 'a11ce000-0000-4000-8000-000000000001',
   6.40, 'EUR', 630.40, 98.5, 'food', 'Pastéis de nata ×4', '2026-05-01 10:15+01'),
  ('7a1b0000-0000-4000-8000-000000000001', 'da000000-0000-4000-8000-000000000002',
   null, 'a11ce000-0000-4000-8000-000000000001',
   24.30, 'EUR', 2393.55, 98.5, 'transport', 'Train Lisbon → Coimbra', '2026-05-02 14:00+01'),
  ('7a1b0000-0000-4000-8000-000000000001', 'da000000-0000-4000-8000-000000000003',
   null, 'a11ce000-0000-4000-8000-000000000001',
   92.00, 'EUR', 9062.00, 98.5, 'accommodation', 'Guesthouse in Ribeira', '2026-05-03 15:00+01');
