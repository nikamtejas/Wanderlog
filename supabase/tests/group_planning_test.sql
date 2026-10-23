-- Group planning tests (T-3.3 part B): splits always add up and only the payer sets them,
-- settling is honest, and chat, polls and packing stay inside the group with the right roles.
-- Run with: npx supabase test db
begin;
create extension if not exists pgtap with schema extensions;

select plan(43);

-- ── Setup (as postgres) ───────────────────────────────────────────────
-- O: owner. M: member. V: viewer. S: stranger.
insert into auth.users (id, email, aud, role, raw_user_meta_data)
values
  ('40000000-0000-4000-8000-000000000001', 'o@planning.test', 'authenticated', 'authenticated', '{}'),
  ('40000000-0000-4000-8000-000000000002', 'm@planning.test', 'authenticated', 'authenticated', '{}'),
  ('40000000-0000-4000-8000-000000000003', 'v@planning.test', 'authenticated', 'authenticated', '{}'),
  ('40000000-0000-4000-8000-000000000004', 's@planning.test', 'authenticated', 'authenticated', '{}');

insert into public.trips (id, owner_id, title, start_date, visibility)
values ('50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', 'Group', '2026-05-01', 'private');

-- The owner's row comes from the trips trigger; the others join as in part A.
insert into public.trip_members (trip_id, user_id, role, status, color, joined_at)
values
  ('50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000002', 'member', 'joined', 1, now()),
  ('50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000003', 'viewer', 'joined', 2, now());

insert into public.expenses (id, trip_id, payer_id, amount, currency, note)
values
  ('60000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001',
   '40000000-0000-4000-8000-000000000001', 90, 'EUR', 'Dinner'),
  ('60000000-0000-4000-8000-000000000002', '50000000-0000-4000-8000-000000000001',
   '40000000-0000-4000-8000-000000000002', 30, 'EUR', 'Taxi');

-- The trigger takes the creator from the JWT.
select set_config('request.jwt.claims', '{"sub":"40000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
insert into public.packing_items (id, trip_id, label)
values ('70000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', 'Tent');

set local role authenticated;

-- ── O: splits dinner three ways ───────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"40000000-0000-4000-8000-000000000001","role":"authenticated"}', true);

select throws_ok(
  $$ select public.set_expense_splits('60000000-0000-4000-8000-000000000001', 'custom',
       '[{"user_id":"40000000-0000-4000-8000-000000000001","share":50},
         {"user_id":"40000000-0000-4000-8000-000000000002","share":30}]') $$,
  '22023', 'split_mismatch', 'shares must add up to the amount'
);
select throws_ok(
  $$ select public.set_expense_splits('60000000-0000-4000-8000-000000000001', 'custom',
       '[{"user_id":"40000000-0000-4000-8000-000000000001","share":89.995},
         {"user_id":"40000000-0000-4000-8000-000000000002","share":0.005}]') $$,
  '22023', 'invalid_split', 'shares are whole cents'
);
select throws_ok(
  $$ select public.set_expense_splits('60000000-0000-4000-8000-000000000001', 'equal',
       '[{"user_id":"40000000-0000-4000-8000-000000000001","share":45},
         {"user_id":"40000000-0000-4000-8000-000000000004","share":45}]') $$,
  '23514', 'not_member', 'only joined members can be in a split'
);
select lives_ok(
  $$ select public.set_expense_splits('60000000-0000-4000-8000-000000000001', 'equal',
       '[{"user_id":"40000000-0000-4000-8000-000000000001","share":30},
         {"user_id":"40000000-0000-4000-8000-000000000002","share":30},
         {"user_id":"40000000-0000-4000-8000-000000000003","share":30}]') $$,
  'the payer splits an expense equally'
);
select results_eq(
  $$ select count(*), sum(share), (select split_method from public.expenses
       where id = '60000000-0000-4000-8000-000000000001')
     from public.expense_splits where expense_id = '60000000-0000-4000-8000-000000000001' $$,
  $$ values (3::bigint, 90::numeric, 'equal'::public.split_method) $$,
  'the split is saved with its method'
);
select throws_ok(
  $$ update public.expenses set amount = 120 where id = '60000000-0000-4000-8000-000000000001' $$,
  '23514', 'has_splits', 'a split expense''s amount cannot change under the split'
);

-- ── M: member ─────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"40000000-0000-4000-8000-000000000002","role":"authenticated"}', true);

select results_eq(
  $$ select note, split_method from public.shared_expenses where id = '60000000-0000-4000-8000-000000000001' $$,
  $$ values ('Dinner'::text, 'equal'::public.split_method) $$,
  'members see split expenses, with the note'
);
select throws_ok(
  $$ select public.set_expense_splits('60000000-0000-4000-8000-000000000001', 'equal', '[]') $$,
  'P0002', 'not_found', 'only the payer sets the split'
);
select throws_ok(
  $$ insert into public.expense_splits (expense_id, trip_id, user_id, share)
     values ('60000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001',
             '40000000-0000-4000-8000-000000000002', 1) $$,
  '42501', null, 'splits cannot be written directly'
);
select lives_ok(
  $$ select public.set_expense_splits('60000000-0000-4000-8000-000000000002', 'custom',
       '[{"user_id":"40000000-0000-4000-8000-000000000002","share":10},
         {"user_id":"40000000-0000-4000-8000-000000000001","share":20}]') $$,
  'members split their own expenses'
);

update public.expense_splits set settled = true
where expense_id = '60000000-0000-4000-8000-000000000001' and user_id = '40000000-0000-4000-8000-000000000002';
update public.expense_splits set settled = true
where expense_id = '60000000-0000-4000-8000-000000000001' and user_id = '40000000-0000-4000-8000-000000000003';
select results_eq(
  $$ select user_id, settled, settled_at is not null from public.expense_splits
     where expense_id = '60000000-0000-4000-8000-000000000001' and user_id <> '40000000-0000-4000-8000-000000000001'
     order by user_id $$,
  $$ values ('40000000-0000-4000-8000-000000000002'::uuid, true, true),
            ('40000000-0000-4000-8000-000000000003'::uuid, false, false) $$,
  'you mark your own share settled, never someone else''s'
);

select results_eq(
  $$ select debtor_id, creditor_id, currency, amount from public.trip_balances('50000000-0000-4000-8000-000000000001')
     order by debtor_id $$,
  $$ values ('40000000-0000-4000-8000-000000000001'::uuid, '40000000-0000-4000-8000-000000000002'::uuid, 'EUR'::text, 20::numeric),
            ('40000000-0000-4000-8000-000000000003'::uuid, '40000000-0000-4000-8000-000000000001'::uuid, 'EUR'::text, 30::numeric) $$,
  'balances add up the open shares, leaving out settled ones and your own share'
);
select is_empty(
  $$ select 1 from public.trip_balances('00000000-0000-4000-8000-000000000000') $$,
  'balances of other trips are empty'
);

-- ── V: viewer ─────────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"40000000-0000-4000-8000-000000000003","role":"authenticated"}', true);

select is(
  (select count(*) from public.shared_expenses where trip_id = '50000000-0000-4000-8000-000000000001'),
  2::bigint,
  'viewers see the group''s split expenses'
);
insert into public.messages (trip_id, body) values ('50000000-0000-4000-8000-000000000001', 'Hi from V');
select is(
  (select sender_id from public.messages where body = 'Hi from V'),
  '40000000-0000-4000-8000-000000000003'::uuid,
  'viewers chat'
);
select throws_ok(
  $$ select public.create_poll('50000000-0000-4000-8000-000000000001', 'Q?', array['a', 'b']) $$,
  '42501', 'not_allowed', 'viewers cannot create polls'
);
select throws_ok(
  $$ insert into public.packing_items (trip_id, label) values ('50000000-0000-4000-8000-000000000001', 'Hat') $$,
  '42501', null, 'viewers cannot add packing items'
);

-- ── S: stranger ───────────────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"40000000-0000-4000-8000-000000000004","role":"authenticated"}', true);

select is_empty(
  $$ select 1 from public.shared_expenses where trip_id = '50000000-0000-4000-8000-000000000001'
     union all select 1 from public.expense_splits
     union all select 1 from public.messages
     union all select 1 from public.polls
     union all select 1 from public.packing_items $$,
  'strangers see none of the group''s money, chat, polls or packing'
);
select throws_ok(
  $$ insert into public.messages (trip_id, body) values ('50000000-0000-4000-8000-000000000001', 'spam') $$,
  '42501', null, 'strangers cannot post in the group chat'
);
select is(
  public.settle_up('50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001'),
  0,
  'settling up only touches shares between you and that person'
);

-- ── O: settles up with V ──────────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"40000000-0000-4000-8000-000000000001","role":"authenticated"}', true);

select is(
  public.settle_up('50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000003'),
  1,
  'settling up marks the open shares between two people'
);
select throws_ok(
  $$ select public.set_expense_splits('60000000-0000-4000-8000-000000000001', 'equal', '[]') $$,
  '23514', 'settled_splits', 'a split cannot be changed after someone settled'
);

-- Chat moderation
insert into public.messages (trip_id, body) values ('50000000-0000-4000-8000-000000000001', 'Meet at 8');
select throws_ok(
  $$ insert into public.messages (trip_id, sender_id, body)
     values ('50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000002', 'fake') $$,
  '42501', null, 'nobody posts as someone else'
);
update public.messages set body = 'Meet at 9' where body = 'Meet at 8';
select ok(
  (select edited_at is not null from public.messages where body = 'Meet at 9'),
  'senders edit their messages, marked as edited'
);
delete from public.messages where body = 'Hi from V';
select is_empty($$ select 1 from public.messages where body = 'Hi from V' $$, 'managers delete any message');

-- ── M: chat, polls and packing ────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"40000000-0000-4000-8000-000000000002","role":"authenticated"}', true);

update public.messages set body = 'Hacked' where body = 'Meet at 9';
delete from public.messages where body = 'Meet at 9';
select is(
  (select count(*) from public.messages where body = 'Meet at 9'),
  1::bigint,
  'members cannot edit or delete others'' messages'
);

select throws_ok(
  $$ select public.create_poll('50000000-0000-4000-8000-000000000001', 'Where?', array['Porto']) $$,
  '22023', 'invalid_poll', 'a poll needs at least two options'
);
select lives_ok(
  $$ select public.create_poll('50000000-0000-4000-8000-000000000001', 'Where next?', array['Porto', ' Sintra ', 'Faro']) $$,
  'members create polls'
);
select results_eq(
  $$ select o.label from public.poll_options o join public.polls p on p.id = o.poll_id
     where p.question = 'Where next?' order by o.position $$,
  $$ values ('Porto'::text), ('Sintra'::text), ('Faro'::text) $$,
  'options keep their order'
);

select public.vote_in_poll(
  (select id from public.polls where question = 'Where next?'),
  array[(select o.id from public.poll_options o where o.label = 'Porto')]
);
select public.vote_in_poll(
  (select id from public.polls where question = 'Where next?'),
  array[(select o.id from public.poll_options o where o.label = 'Sintra')]
);
select results_eq(
  $$ select o.label from public.poll_votes v join public.poll_options o on o.id = v.option_id
     where v.user_id = '40000000-0000-4000-8000-000000000002' $$,
  $$ values ('Sintra'::text) $$,
  'voting again replaces your vote'
);
select throws_ok(
  $$ select public.vote_in_poll((select id from public.polls where question = 'Where next?'),
       array(select o.id from public.poll_options o where o.label in ('Porto', 'Faro'))) $$,
  '22023', 'invalid_vote', 'a single-choice poll takes one option'
);
select throws_ok(
  $$ select public.vote_in_poll((select id from public.polls where question = 'Where next?'),
       array['60000000-0000-4000-8000-000000000001'::uuid]) $$,
  '22023', 'invalid_vote', 'votes must be for the poll''s own options'
);

select throws_ok(
  $$ insert into public.packing_items (trip_id, label, assigned_to)
     values ('50000000-0000-4000-8000-000000000001', 'Sunscreen', '40000000-0000-4000-8000-000000000004') $$,
  '23514', 'not_member', 'items are assigned to members only'
);
insert into public.packing_items (trip_id, label, assigned_to)
values ('50000000-0000-4000-8000-000000000001', 'Sunscreen', '40000000-0000-4000-8000-000000000003');
select is(
  (select created_by from public.packing_items where label = 'Sunscreen'),
  '40000000-0000-4000-8000-000000000002'::uuid,
  'members add packing items as themselves'
);
update public.packing_items set is_checked = true where label = 'Tent';
select is(
  (select checked_by from public.packing_items where label = 'Tent'),
  '40000000-0000-4000-8000-000000000002'::uuid,
  'anyone in the group checks items off'
);
select throws_ok(
  $$ update public.packing_items set label = 'Hammock' where label = 'Tent' $$,
  '42501', 'not_allowed', 'only the creator or a manager renames an item'
);
delete from public.packing_items where label = 'Tent';
select is(
  (select count(*) from public.packing_items where label = 'Tent'),
  1::bigint,
  'members cannot delete others'' items'
);

-- ── V votes; O closes the poll ────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub":"40000000-0000-4000-8000-000000000003","role":"authenticated"}', true);

select lives_ok(
  $$ select public.vote_in_poll((select id from public.polls where question = 'Where next?'),
       array[(select o.id from public.poll_options o where o.label = 'Faro')]) $$,
  'viewers vote'
);
update public.polls set closes_at = now() where question = 'Where next?';
select is(
  (select closes_at from public.polls where question = 'Where next?'),
  null::timestamptz,
  'only the creator or a manager closes a poll'
);

select set_config('request.jwt.claims', '{"sub":"40000000-0000-4000-8000-000000000001","role":"authenticated"}', true);
update public.polls set closes_at = now() where question = 'Where next?';
update public.packing_items set label = 'Big tent' where label = 'Tent';
select ok(
  exists (select 1 from public.packing_items where label = 'Big tent'),
  'the creator renames their item'
);

select set_config('request.jwt.claims', '{"sub":"40000000-0000-4000-8000-000000000002","role":"authenticated"}', true);
select throws_ok(
  $$ select public.vote_in_poll((select id from public.polls where question = 'Where next?'), array[]::uuid[]) $$,
  '23514', 'poll_closed', 'closed polls take no votes'
);

-- ── Realtime and anonymous ────────────────────────────────────────────
reset role;
select set_eq(
  $$ select tablename::text from pg_publication_tables
     where pubname = 'supabase_realtime' and tablename in ('messages', 'poll_votes', 'packing_items') $$,
  array['messages', 'poll_votes', 'packing_items'],
  'chat, votes and packing stream live'
);

set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is_empty($$ select 1 from public.messages $$, 'anonymous users cannot read chats');

select * from finish();
rollback;
