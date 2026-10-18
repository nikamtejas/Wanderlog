create type public.media_kind as enum ('photo', 'video');
-- 'public' objects must have EXIF GPS stripped before upload (CLAUDE.md rule 4).
create type public.media_bucket as enum ('private', 'public');

-- Metadata only; the files live in Cloudflare R2 (T-2.1). No location column on purpose.
create table public.media (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  trip_id uuid not null references public.trips (id) on delete cascade,
  step_id uuid,
  kind public.media_kind not null,
  bucket public.media_bucket not null default 'private',
  object_key text not null unique,
  mime_type text,
  width integer check (width > 0),
  height integer check (height > 0),
  duration_s real check (duration_s >= 0),
  taken_at timestamptz,
  caption text check (char_length(caption) <= 2200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind = 'video' or duration_s is null),
  foreign key (trip_id, step_id) references public.steps (trip_id, id)
    on delete set null (step_id)
);

create index media_trip_id_taken_at_idx on public.media (trip_id, taken_at);
create index media_step_id_idx on public.media (step_id);
create index media_owner_id_idx on public.media (owner_id);

create trigger media_set_updated_at
  before update on public.media
  for each row execute function private.set_updated_at();

alter table public.media enable row level security;

create policy "Owners can read their media"
  on public.media for select
  to authenticated
  using (owner_id = (select auth.uid()));

create policy "Trip owners can add media"
  on public.media for insert
  to authenticated
  with check (owner_id = (select auth.uid()) and private.is_trip_owner(trip_id));

create policy "Owners can update their media"
  on public.media for update
  to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()) and private.is_trip_owner(trip_id));

create policy "Owners can delete their media"
  on public.media for delete
  to authenticated
  using (owner_id = (select auth.uid()));
