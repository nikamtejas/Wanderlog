# CLAUDE.md — Wanderlog

Instructions for Claude Code. Read this before every task. Two developers work on this repo from two GitHub accounts: **Tejas** (GitHub: @nikamtejas, repo owner) and **Pranali** (GitHub: @pranaliBmore). Repo: github.com/nikamtejas/wanderlog. See README.md for the full feature list and ownership table, SETUP.md for setup, and PROMPTS.md for the task prompts (T- = Tejas, P- = Pranali, S- = both). When someone says "run T-1.1" or "run P-2.1", follow that prompt from PROMPTS.md. Respect the ⏳ dependencies: if a required prompt isn't merged into main yet, stop and tell me.

## What we're building

Wanderlog is a Polarsteps-style travel journal app for iOS, Android and web:
- world map with day-by-day route lines and trip replay
- trips → days → steps (location, timestamps, story, media)
- daily diary, detailed expenses in any currency (converted to home currency)
- AI writing assistant (captions, diary, blog, vlog text from photos)
- strong location privacy (visibility levels, city-only pins, hidden zones, delayed sharing)
- social: follow people OR single trips, feed, likes, comments, notifications, share links
- group trips: "join my trip" invites (link, QR, username) and join requests, roles (owner, co-organizer, member, viewer), one shared map with a color per member, shared diary, split expenses + settle up, group chat, polls, packing list, opt-in live location
- events: meetups, group hikes, festivals and tours with date, place, capacity, RSVP (going / maybe / waitlist), discovery on the map, event chat, reminders, .ics calendar export (paid events later)
- later: background tracking, offline mode, travel book PDF, Premium, creators, paid trips (EUR)

## Tech stack (do not change without asking)

- Expo (latest SDK) + React Native + **TypeScript strict**, Expo Router, NativeWind
- Maps: `maplibre-react-native` with free OpenStreetMap-based tiles
- Places: Nominatim (max 1 request/second, custom User-Agent, debounce + cache). Nearby services: Overpass API (cache + rate-limit)
- Backend: **Supabase**: Postgres + PostGIS, Auth (email, Google, Apple), Realtime, Edge Functions (Deno)
- Media: **Cloudflare R2** via signed upload URLs from an Edge Function (`media-private`, `media-public`)
- Server state: TanStack Query. Local state: Zustand. Local storage: MMKV
- Lists: FlashList. Animation: Reanimated. Images: expo-image
- AI: Gemini API, **only** from the Edge Function `ai-write`
- Currency: Frankfurter API (cache rates per day). Weather: Open-Meteo
- Tests: Jest + React Native Testing Library, Maestro for E2E, SQL tests for RLS
- Errors: Sentry. Builds: Expo EAS

## Hard rules

1. **Free first.** Only free or free-tier services. Never add a paid API, SDK or service without asking.
2. **Secrets.** Never hardcode keys. Client may only use `EXPO_PUBLIC_*` vars (Supabase URL + anon key, Sentry DSN). Gemini, R2, Stripe and RevenueCat keys live only in Edge Function secrets. Never print secrets in output, logs or commits.
3. **Security in the database.** Every table has Row Level Security. Privacy rules (visibility, `location_precision`, `publish_after`, hidden zones, paywalls) are enforced in RLS/views, never only in the UI.
4. **Photos.** Strip EXIF GPS data before anything goes to `media-public`.
5. **Ask before:** deleting files, changing the database schema, adding dependencies, changing shared code in `src/components/ui/` or `src/lib/`, or changing CI/EAS config.
6. **Don't touch the other person's open work.** If a task needs files someone else is editing on another branch, stop and tell me.

## Git workflow (Tejas and Pranali do all Git themselves)

- **Claude never runs Git write commands.** No `git add`, `commit`, `push`, `pull`, `checkout`, `switch`, `branch`, `merge`, `rebase`, `stash`, `reset`, `tag`, and no `gh pr create` / `gh pr merge`. Tejas and Pranali do all of this themselves.
- Claude may use read-only Git to understand the code: `git status`, `git log`, `git diff`, `git show`, `git branch --show-current`.
- Before starting a task, check `git status` and `git branch --show-current`. If you're on `main` or there are uncommitted changes from another task, stop and tell me which commands to run first.
- When a task is done, suggest (as text only): a branch name (`feature/…`, `fix/…`, `db/…`, `chore/…`), Conventional Commit messages (`feat(scope): …`, `fix(scope): …`, `db: …`, `chore: …`, `test: …`), and a PR description (what changed, how to test on a phone, screenshots needed, any migration or env var).
- Keep each task small: one feature, ideally under 400 changed lines.

## Database and migrations

- Create migrations only with `npx supabase migration new <name>`. Never edit a merged migration.
- Before creating a migration, ask me to confirm I've pulled the latest `main`. Only one open schema PR at a time; warn me if another migration was merged meanwhile.
- After schema changes: `npx supabase db reset`, then `npx supabase gen types typescript --local > src/types/database.ts`.
- Add indexes for geo queries (GiST on geography columns) and for feed queries.
- Core tables: profiles, trips, trip_days, steps, route_points, media, expenses, follows_users, follows_trips, likes, comments, notifications (later: purchases, subscriptions, creator_tiers).
- Group trips: trip_members (trip, user, role, status: invited|requested|joined|left), trip_invites (token, expires_at, max_uses), expense_splits (expense, user, share, settled), messages (trip or event, sender, body, media), polls, poll_options, poll_votes, packing_items, live_locations (user, trip, location, expires_at).
- Events: events (host, title, description, location geography(Point), starts_at, ends_at, capacity, visibility, price later), event_attendees (event, user, status: going|maybe|waitlist|declined), event_reports.

## Group trip and event rules

- A member edits only their own steps, media and expenses. The owner and co-organizers manage members, invites and trip settings.
- Each member's own privacy settings still apply inside a group trip. Hidden zones are never shown, even to members.
- Live location is opt-in, time-limited (auto-expires), visible only to members of that trip, and can be stopped with one tap.
- Invite links expire and can be revoked. Open trips and events use join requests, approved by the owner or host.
- Expense splits support equal, percentage and custom amounts, in each member's home currency. Write unit tests for balances and settle-up.
- Events: enforce capacity and waitlist in the database (no overbooking under concurrent RSVPs). Show exact meeting points only to confirmed attendees if the host chooses.
- Safety: report and block on chats, events and members; hosts can remove attendees; show a safety tip to meet in public places.

## Code style

- Feature folders: `src/features/<feature>/` with `api.ts` (Supabase queries + TanStack hooks), `components/`, `hooks/`, `types.ts`, `__tests__/`.
- Screens in `app/` stay thin and call feature hooks.
- Small, typed components. No `any`. Prefer named exports.
- Reuse shared components in `src/components/ui/` before creating new ones.
- All user-facing text goes through a strings file, ready for translation (English first, German next).
- Handle loading, empty and error states on every screen.

## Design direction

Premium, calm and simple, so anyone can use it:
- generous white space, warm neutral palette + one accent color, elegant serif headings + clean sans-serif body
- photos and maps are the hero; minimal chrome
- smooth motion (Reanimated), subtle haptics, 60fps+
- max 5 tabs, big touch targets, icons with labels
- dark mode, dynamic text size, screen-reader labels
- emotional touches: "On this day" memories, milestone celebrations, a world map that fills in, Trip Wrapped

## Performance

- Paginate every list (FlashList + infinite queries). Never load all rows.
- Serve resized images from R2/CDN, never full originals in lists.
- Memoize map layers. Cluster markers when there are many.
- Offline-first: cache locally, queue writes, sync when online.

## Definition of done (run after every change)

1. `npm run typecheck`, then fix all errors
2. `npm run lint`, then fix all errors
3. `npm test`, with tests added for business logic (expenses, currency, privacy, follows)
4. For DB changes: RLS tests pass, and a second user cannot see private data
5. Give a short summary: what changed, files touched, how to test it on a phone, anything I must do manually, plus the suggested commit message(s) and PR description for me to use. Do not commit or push.

## Commands

```bash
npx expo start                 # dev server
npx expo run:ios | run:android # dev build (needed for MapLibre, background location)
npm run typecheck && npm run lint && npm test
npx supabase start             # local Supabase (Docker)
npx supabase db reset          # apply migrations + seed
npx supabase functions serve   # run Edge Functions locally
eas build --profile preview --platform all
```

## Current status

- [ ] Setup (repo, Expo app, Supabase, CI)
- [ ] V1: trips, steps, map, diary, expenses
- [ ] V2: media, AI, privacy, replay
- [ ] V3: social + group trips
- [ ] V4: tracking, offline, travel book, planner, events, group live location
- [ ] V5–V6: Premium, creators, payments

Update this checklist when I tell you a phase is merged.
