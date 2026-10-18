-- Extensions live in the `extensions` schema (Supabase convention), so reference
-- their types with the schema prefix, e.g. extensions.geography, extensions.citext.
create extension if not exists postgis with schema extensions;
create extension if not exists citext with schema extensions;

-- Helpers that RLS policies call. Not exposed through the API (only `public` is).
create schema if not exists private;
grant usage on schema private to authenticated, anon;

-- Keeps updated_at current on every UPDATE. Attach with a BEFORE UPDATE trigger.
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
