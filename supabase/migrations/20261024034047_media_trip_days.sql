-- P-4.4 (part B): vlogs on days. A video (an uploaded clip or a YouTube link) can belong to a
-- day of the trip instead of a step. Who sees it doesn't change: day media follows the same
-- rules as any trip media without a step (owner, trip visibility, member and privacy rules).

alter table public.media add column trip_day_id uuid;

alter table public.media
  -- The day must be on the media's own trip; deleting the day keeps the media on the trip.
  add constraint media_trip_day_fkey foreign key (trip_id, trip_day_id)
    references public.trip_days (trip_id, id) on delete set null (trip_day_id),
  -- On a step (which has its own day) or on a day, not both.
  add constraint media_step_or_day check (step_id is null or trip_day_id is null);

create index media_trip_day_idx on public.media (trip_day_id) where trip_day_id is not null;

-- Same view as group_trips, with trip_day_id added at the end (create or replace can only append).
create or replace view public.shared_media with (security_barrier = true) as
select
  m.id,
  m.trip_id,
  m.step_id,
  m.owner_id,
  m.kind,
  m.bucket,
  m.object_key,
  m.mime_type,
  m.width,
  m.height,
  m.duration_s,
  m.taken_at,
  m.caption,
  m.external_url,
  private.stricter(t.visibility, m.visibility) as visibility,
  m.created_at,
  m.trip_day_id
from public.media m
join public.trips t on t.id = m.trip_id
where m.owner_id = (select auth.uid())
  or (
    (
      private.outsider_sees(t.id, t.owner_id, m.owner_id, private.stricter(t.visibility, m.visibility))
      or private.member_sees(t.id, m.visibility)
    )
    and (m.step_id is null or private.can_see_step(m.step_id))
  );
