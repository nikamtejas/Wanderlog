# PROMPTS.md — Claude Code prompts for Tejas & Pranali

Copy-paste these into Claude Code, one at a time. Claude reads CLAUDE.md automatically, so the stack and rules are already known.

- **T-** prompts are for **Tejas** (@nikamtejas)
- **P-** prompts are for **Pranali** (@pranaliBmore)
- **S-** prompts are for **both**, every session
- ⏳ **Needs** = wait until that prompt's PR is merged into `main`
- 🧠 = start in **plan mode** (press `Shift+Tab` until it says plan mode), review the plan, then approve

**Claude only writes code and runs checks. It never commits, pushes, pulls, switches branches or opens PRs.** Tejas and Pranali do all Git themselves.

Your loop for every prompt:
1. You: `git checkout main && git pull && git checkout -b <branch>`
2. Claude Code: `run S-1`, then the task prompt (e.g. `run T-1.1`)
3. You: test on your phone
4. Claude Code: `run S-2` (checks + suggested commit message and PR text)
5. You: `git add . && git commit -m "<message>" && git push -u origin <branch>`, then open the PR on GitHub
6. Teammate: checks out your branch, runs `run S-3`, approves on GitHub, and you merge

---

## 🔁 Session prompts (both)

### S-1 · Start a session

```text
I'm <Tejas|Pranali>. I've already pulled main and created my branch myself.
Start my session (don't run any git write commands):
1. Show the current branch and git status. If I'm on main or have leftover
   changes, stop and tell me what to run.
2. Summarize what was merged recently (git log --oneline -15) in plain words,
   especially what my teammate changed.
3. If there are new migrations, run npx supabase db reset and regenerate types.
4. Run typecheck and tests to confirm everything is healthy. Then wait for my task.
```

### S-2 · Finish a feature and open a PR

```text
I'm done with this feature. Don't commit or push, I'll do that. Please:
1. Run typecheck, lint and tests, and fix anything failing.
2. Show me a summary of git diff and check nothing unrelated changed.
3. Give me, as text to copy: the Conventional Commit message(s), and a PR
   description with what changed, why, how to test on a phone (steps),
   screenshots needed, any migration or new env var, and "Closes #<issue>".
```

### S-3 · Review my teammate's PR

```text
I've checked out my teammate's PR branch myself. Review it (don't change code,
don't run git write commands):
1. Install deps if package.json changed, and reset the DB if there are migrations.
2. Review git diff main...HEAD against CLAUDE.md: security (RLS, secrets, EXIF),
   privacy rules, performance, types, tests, design direction, file ownership.
3. Run typecheck, lint and tests.
4. Give me a short list: must-fix, nice-to-have, and what to test by hand on my
   phone, written so I can paste it as a GitHub review comment.
```

### S-4 · Resolve a merge conflict

```text
I ran git merge main myself and have conflicts. Don't run git commands except
git status and git diff. Explain each conflicted file in plain words, edit the
files to keep both people's changes where possible, and ask me before choosing
one side. If migrations clash, rename mine to a newer timestamp instead of
editing the other one. Then run all checks and tell me which git commands to run
to finish the merge.
```

### S-5 · I'm stuck / explain

```text
Explain how <feature or file> works in simple words, with the main files involved
and how data flows from the screen to Supabase and back. Don't change anything.
```

---

## 🧰 Phase 0 — Setup

### 🅃 T-0.1 · Create the Expo app (Tejas commits it to `main` as the first commit)

```text
Create a new Expo app in this folder (keep README.md, CLAUDE.md, SETUP.md, PROMPTS.md).
Use TypeScript strict and Expo Router. Set up NativeWind, ESLint + Prettier,
the folder structure from README.md, path aliases (@/), a .env.example with the
EXPO_PUBLIC_* vars, and a .gitignore that excludes .env and node_modules. Add npm
scripts: typecheck, lint, test (Jest + React Native Testing Library). Run the
checks. Don't commit; give me the first commit message. Explain how to run it on
my phone with Expo Go.
```

### 🅃 T-0.2 · Supabase + core schema 🧠 (branch `db/core-schema`)

```text
Set up Supabase in this repo: supabase init, local dev with Docker, src/lib/supabase.ts
client (AsyncStorage session), and seed.sql with 2 test users and 1 sample trip.
Plan the V1 core schema as migrations with PostGIS enabled:
profiles, trips, trip_days, steps (geography Point, location_precision,
visibility, publish_after), route_points, media, expenses (amount, currency,
amount_home, category). Add RLS on every table (owner full access; others by
visibility), GiST indexes, and generated types in src/types/database.ts.
Show me the plan first.
```

### 🅃 T-0.3 · CI and quality (branch `chore/ci`)

```text
Add a GitHub Actions workflow that runs on every PR: npm ci, typecheck, lint, tests.
Add a PR template (.github/pull_request_template.md) with: what changed, how to test,
screenshots, migrations, checklist from CLAUDE.md "Definition of done".
Add CODEOWNERS so PRs auto-request review from the other person.
```

### 🄿 P-0.1 · Check the project (after cloning)

```text
I'm Pranali and I just cloned the repo. Check my setup: node, docker, supabase
local, .env values present (don't print them), expo start works. Then explain the
folder structure and CLAUDE.md rules in 10 short bullet points.
```

### 🄿 P-0.2 · Design system 🧠 (branch `feature/design-system`) ⏳ Needs T-0.1

```text
Build the design system in src/components/ui/ following the "Design direction"
in CLAUDE.md: premium, calm and simple.
- theme tokens: warm neutral palette + one accent, light and dark mode,
  spacing scale, radius, shadows
- typography: an elegant serif for headings and a clean sans-serif for body
  (free Google Fonts via expo-font), dynamic text size support
- components: Button, IconButton, Card, PhotoCard, Sheet (bottom sheet), Input,
  Chip, Avatar, EmptyState, Skeleton loader, Toast
- subtle haptics on press and Reanimated press animations
- a /dev/ui screen that shows every component (a living style guide)
Show me 2 palette options first and let me choose.
```

### 🄿 P-0.3 · App shell and auth screens (branch `feature/app-shell`) ⏳ Needs P-0.2, T-0.2

```text
Build the app shell with Expo Router: bottom tabs Map, Trips, Add (+), Feed, Profile
with icons and labels. Build onboarding (3 screens: welcome, pick home country +
currency, allow location) and sign in / sign up with Supabase Auth (email first,
Google and Apple buttons prepared). Logged-out users only see onboarding and auth.
Use only design-system components. Handle loading and error states.
```

---

## 🗺️ Phase V1 — Trips, map, diary, expenses

### 🅃 T-1.1 · Trips and steps (branch `feature/trips-steps`)

```text
Build src/features/trips and src/features/steps:
- my trips list (FlashList), create/edit/delete a trip (title, cover, dates, visibility)
- trip detail screen with steps grouped by day
- add a step: search a place with Nominatim (1 req/sec, custom User-Agent,
  debounce, cache) or use my current location (expo-location), plus arrival time,
  story text and visibility
- TanStack Query hooks with optimistic updates
Tests for date grouping and the Nominatim rate limiter.
```

### 🅃 T-1.2 · Journey map 🧠 (branch `feature/journey-map`) ⏳ Needs T-1.1

```text
Set up an Expo development build (MapLibre can't run in Expo Go) and explain how
we both install it. Build src/features/map with maplibre-react-native and free
OpenStreetMap-based tiles:
- trip map: numbered step markers, route line Day 1 → last day, a color per day,
  tap marker → step preview card
- world map on the Map tab: all my trips, visited countries filled in, marker clustering
- memoize layers for 60fps
```

### 🄿 P-1.1 · Daily diary and timeline (branch `feature/diary`) ⏳ Needs T-1.1

```text
Build src/features/diary:
- one diary page per trip day: date, that day's steps, weather from Open-Meteo
  (cached), photos placeholder, free-text diary with autosave
- timeline view: Day 1 → last day with timestamps per step, smooth scrolling
- swipe between days with a nice Reanimated transition
Use design-system components only. Don't change trips/steps files; if I need a
new hook from them, tell me and I'll ask Tejas.
```

### 🄿 P-1.2 · Expenses and currency (branch `feature/expenses`) ⏳ Needs T-0.2

```text
Build src/features/expenses:
- add/edit/delete an expense on a trip or step: category (transport, stay, food,
  activities, visa, shopping, other), amount, currency picker, note
- convert to my home currency with the Frankfurter API, cache rates per day,
  store amount_home
- summary screen: totals per day, trip and country, average per day,
  category breakdown chart
Unit tests for currency conversion, rounding and totals.
```

✅ **V1 check (both):** create a trip with 5 steps across 3 days on Tejas's phone, view it on Pranali's phone, then tag `v1`.

---

## 📸 Phase V2 — Photos, AI, privacy, replay

### 🅃 T-2.1 · Photos and videos on R2 (branch `feature/media`)

```text
Build src/features/media and an Edge Function r2-upload:
- pick photos/videos (expo-image-picker), compress, read EXIF date + GPS to
  suggest the right day/step
- the Edge Function returns signed upload URLs for R2 buckets media-private and
  media-public (R2 keys only in function secrets)
- strip EXIF GPS before anything goes to media-public
- several image sizes for lists vs full screen, expo-image caching
- YouTube links as video option
Tests for the EXIF stripping.
```

### 🅃 T-2.2 · Location privacy 🧠 (branch `db/privacy`)

```text
Implement privacy in the database:
- visibility per trip/step/media/expense: public, followers, selected, private
- location_precision: exact, city (snap to city center), hidden
- hidden zones (e.g. home) table: steps inside a zone are never public
- publish_after: a step appears to others only after this time
- secure views for public reads, RLS everywhere
- SQL tests proving another user cannot see hidden or private data
Plus a privacy settings screen. Show me the plan first.
```

### 🄿 P-2.1 · AI writing assistant (branch `feature/ai-write`) ⏳ Needs T-2.1

```text
Build an Edge Function ai-write that calls the Gemini API (key only in secrets)
and src/features/ai:
- input: resized photos, place names, dates, notes, tone (casual, poetic,
  informative, funny), output type (caption, diary entry, blog post,
  vlog title + description + hashtags)
- "✨ Suggest" button on steps, diary days and trips → draft in a sheet →
  edit → save
- per-user daily limit table so we stay in the free tier, friendly message when reached
```

### 🄿 P-2.2 · Trip replay and story page (branch `feature/trip-story`) ⏳ Needs T-1.2

```text
Build:
- "▶ Replay": camera flies along the route stop by stop (Reanimated), showing each
  step's photo and story, with play/pause
- trip story page: hero cover, map, timeline, blog text, photo gallery,
  expense summary (respecting privacy), all on one beautiful scroll
- an emotional end card: "12 days · 3 countries · 1,240 km"
```

✅ **V2 check (both):** log in as the second test user and confirm hidden places, private expenses and delayed steps are invisible. Tag `v2`.

---

## 👥 Phase V3 — Social and group trips

### 🅃 T-3.1 · Follow people and trips 🧠 (branch `db/follows`)

```text
Add follows_users (with pending/accepted for private profiles) and follows_trips,
with RLS that respects visibility. Add follow/unfollow/request/approve hooks and
a followers/following list. Followers see "followers" content; trip followers see
only that trip.
```

### 🅃 T-3.2 · Notifications (branch `feature/notifications`) ⏳ Needs T-3.1

```text
Add Expo push notifications via an Edge Function: new step on a followed trip,
new follower, follow request, like, comment, group invite, event reminder.
In-app notification list and settings to turn each type on/off.
```

### 🅃 T-3.3 · Group trips backend 🧠 (branch `db/group-trips`) ⏳ Needs T-3.1

```text
Build the group trip backend from CLAUDE.md "Group trip and event rules":
trip_members (roles owner, co-organizer, member, viewer), trip_invites (token,
expiry, max uses, revoke), join requests for open trips, expense_splits,
messages, polls, poll_options, poll_votes, packing_items. RLS: members edit only
their own content; owner/co-organizers manage members. Hooks for invite by link,
QR and username, join, approve, leave. SQL tests with 3 users.
```

### 🄿 P-3.1 · Profiles (branch `feature/profiles`) ⏳ Needs T-3.1

```text
Build public profiles: avatar, bio, stats (countries, trips, days, km), the world
map that fills in, trip grid, follow button (person) and "follow this trip only"
on each trip. Edit profile screen. Make it feel personal and premium.
```

### 🄿 P-3.2 · Feed, likes and comments (branch `feature/feed`) ⏳ Needs T-3.1

```text
Build the Feed tab with FlashList + infinite scroll: new steps and posts from
people and trips I follow, newest first, live updates with Supabase Realtime.
Add likes (with a nice animation), comments with replies, bookmarks, and
report/block. I'll ask Tejas if I need a schema change.
```

### 🄿 P-3.3 · Share links (branch `feature/share`)

```text
Build public share pages with Expo Router web: a trip page with map, timeline,
blog, photos and allowed expenses, plus Open Graph previews for WhatsApp/Instagram.
"Share" button with the native share sheet.
```

### 🄿 P-3.4 · Group trip UI (branch `feature/group-trips-ui`) ⏳ Needs T-3.3

```text
Build the group trip screens:
- "Join my trip" invite sheet: link, QR code, search username; join request inbox
- shared map and timeline with a color per member and avatars on markers
- shared diary, each member adding their own entries
- split expenses: equal / % / custom, balances per person, "settle up" flow
- group chat (Realtime), polls (dates, places), packing list with check-offs
Unit tests for balance and settle-up calculations.
```

✅ **V3 check (both):** with 3 accounts, follow a person, follow one trip, create a group trip, join by QR, split an expense and receive a push. Tag `v3`.

---

## 📍 Phase V4 — Tracking, offline, events, extras

### 🅃 T-4.1 · Background tracking 🧠 (branch `feature/tracking`)

```text
Add Polarsteps-style auto-tracking with expo-location + expo-task-manager:
battery-friendly updates (distance filter, significant changes), offline storage
of points, sync later, stop detection (30+ min) → suggest a new step.
Clear on/off switch, battery-saver mode, iOS/Android permission texts that will
pass App Store review.
```

### 🅃 T-4.2 · Offline mode (branch `feature/offline`)

```text
Make trips, steps, diary and expenses work offline: local cache (MMKV/SQLite),
a write queue, background sync with conflict handling, and an offline banner.
```

### 🅃 T-4.3 · Group live location (branch `feature/live-location`) ⏳ Needs T-3.3, T-4.1

```text
Add opt-in live location inside a group trip: share for 1h / 8h / until the trip
ends, visible only to that trip's members, auto-expire, stop with one tap,
never inside hidden zones. Show members live on the trip map.
```

### 🄿 P-4.1 · Events 🧠 (branch `feature/events`) — say "I'm changing the schema" first

```text
Build events from CLAUDE.md rules: events, event_attendees (going, maybe,
waitlist, declined), event_reports with RLS and capacity/waitlist enforced in the
database (no overbooking under concurrent RSVPs). Screens: create event
(meetup, hike, festival, tour; optional link to a trip), event page, RSVP,
discover events on the map and list (filter by city, date, type), event chat,
push reminders, "Add to calendar" (.ics). Host tools: approve/remove attendees,
show exact meeting point only to confirmed attendees, safety tip.
```

### 🄿 P-4.2 · Travel book PDF (branch `feature/travel-book`)

```text
Generate a printable travel book with expo-print: cover, route map image, one
section per day with photos and stories, optional expense summary. Elegant
layout matching our design system. Share or save as PDF.
```

### 🄿 P-4.3 · Planner, templates, bucket list (branch `feature/planner`)

```text
Add a trip planner (plan stops and dates before travelling, estimated budget),
"Copy as template" for any public trip, and a bucket list with its own map.
```

### 🄿 P-4.4 · Nearby, vlogs and memories (branch `feature/nearby-memories`)

```text
Add: "Nearby" around a step (hotels, food, ATMs, pharmacies, hospitals, stations)
via the Overpass API, cached and rate-limited; vlogs (YouTube links or short
clips) on days and steps; emotional touches: "On this day" memories,
milestone celebrations (first country, 10,000 km), and a yearly "Trip Wrapped" story.
```

✅ **V4 check (both):** take a real day trip with tracking on, test offline, create an event and RSVP from both phones. Tag `v4`.

---

## 💎 Phase V5–V6 — Premium, creators, payments (later)

### 🅃 T-5.1 · Premium with RevenueCat 🧠

```text
Add Wanderlog Premium with RevenueCat (react-native-purchases), EUR monthly and
yearly, free trial, restore purchases. Webhook Edge Function stores entitlements
in Supabase; RLS checks them. Premium unlocks: unlimited AI, more storage,
travel books, offline maps.
```

### 🅃 T-6.1 · Creators and Stripe 🧠 ⏳ Needs T-5.1

```text
Add creator applications + verified badge, creator tiers and paid trips, with
paid parts enforced in RLS. Web checkout with Stripe Checkout (EUR, cards,
PayPal, SEPA) and payouts with Stripe Connect Express (80/20 split), webhooks
with signature checks, Stripe Tax for EU VAT.
```

### 🄿 P-5.1 · Paywall UI ⏳ Needs T-5.1

```text
Design a premium, honest paywall: benefits, monthly vs yearly with savings,
trial info, restore purchases, legal links. Plus a free preview + unlock screen
for paid creator trips.
```

### 🄿 P-6.1 · Creator dashboard ⏳ Needs T-6.1

```text
Build the creator dashboard: subscribers, earnings, views, top trips, payout
status, and tier management, with clean charts.
```

---

## 🚀 Release (both)

### 🅃 T-R.1 · Builds and stores

```text
Configure EAS Build, Submit and Update: app.config.ts (bundle IDs, icons, splash,
permission texts), dev/preview/production profiles, Sentry, and RELEASE.md with
the manual steps for TestFlight and Google Play internal testing.
```

### 🄿 P-R.1 · Store listing and polish

```text
Prepare store assets: app icon, splash, 6 screenshots per platform with short
captions, app description (EN + DE), privacy labels draft. Then do a polish pass
on every screen: spacing, empty states, loading skeletons, dark mode, accessibility
labels, large text.
```

### 🤝 Both · Final QA

```text
Write a QA checklist for every feature in README.md and walk me through testing it
on my phone. Write each bug as GitHub issue text (title, steps to reproduce,
expected vs actual) for me to paste. Don't create the issues yourself.
```
