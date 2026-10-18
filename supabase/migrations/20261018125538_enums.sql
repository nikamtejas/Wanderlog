-- Who may see a trip or step.
-- V1: only 'public' and 'private' are enforced. 'followers' and 'selected' behave like
-- 'private' until follows (T-3.1) and friend lists / privacy views (T-2.2) exist.
create type public.visibility as enum ('public', 'followers', 'selected', 'private');

-- How precisely a step's location may be shown to others (enforced by privacy views in T-2.2).
create type public.location_precision as enum ('exact', 'city', 'country', 'hidden');

create type public.expense_category as enum (
  'food',
  'transport',
  'accommodation',
  'activities',
  'shopping',
  'other'
);
