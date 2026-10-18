create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  trip_day_id uuid,
  step_id uuid,
  payer_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  amount numeric(12, 2) not null check (amount > 0),
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  -- Converted to the payer's home currency. Empty until a rate is known (e.g. offline).
  amount_home numeric(12, 2) check (amount_home >= 0),
  home_currency char(3) not null check (home_currency ~ '^[A-Z]{3}$'),
  fx_rate numeric(18, 8) check (fx_rate > 0),
  category public.expense_category not null default 'other',
  note text check (char_length(note) <= 500),
  spent_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((amount_home is null) = (fx_rate is null)),
  foreign key (trip_id, trip_day_id) references public.trip_days (trip_id, id)
    on delete set null (trip_day_id),
  foreign key (trip_id, step_id) references public.steps (trip_id, id)
    on delete set null (step_id)
);

create index expenses_trip_id_spent_at_idx on public.expenses (trip_id, spent_at);
create index expenses_trip_day_id_idx on public.expenses (trip_day_id);
create index expenses_step_id_idx on public.expenses (step_id);
create index expenses_payer_id_idx on public.expenses (payer_id);

-- Snapshot the payer's home currency, and skip conversion when it's the same currency.
create function private.prepare_expense()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.home_currency is null then
    select p.home_currency into new.home_currency
    from public.profiles p
    where p.id = new.payer_id;
  end if;

  if new.currency = new.home_currency then
    new.amount_home := new.amount;
    new.fx_rate := 1;
  end if;

  return new;
end;
$$;

create trigger expenses_prepare
  before insert or update on public.expenses
  for each row execute function private.prepare_expense();

create trigger expenses_set_updated_at
  before update on public.expenses
  for each row execute function private.set_updated_at();

alter table public.expenses enable row level security;

-- Owner-only. Group trips (T-3.3) add member access and expense_splits.
create policy "Payers can read their expenses"
  on public.expenses for select
  to authenticated
  using (payer_id = (select auth.uid()) and private.is_trip_owner(trip_id));

create policy "Trip owners can add expenses"
  on public.expenses for insert
  to authenticated
  with check (payer_id = (select auth.uid()) and private.is_trip_owner(trip_id));

create policy "Payers can update their expenses"
  on public.expenses for update
  to authenticated
  using (payer_id = (select auth.uid()) and private.is_trip_owner(trip_id))
  with check (payer_id = (select auth.uid()) and private.is_trip_owner(trip_id));

create policy "Payers can delete their expenses"
  on public.expenses for delete
  to authenticated
  using (payer_id = (select auth.uid()) and private.is_trip_owner(trip_id));
