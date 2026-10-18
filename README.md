# Wanderlog 🌍

A travel journal app for iPhone, Android and web. Track your trips on a world map with day-by-day route lines, write a daily diary, log expenses in any currency, let AI help write your stories, and share your journeys with friends and followers. You decide which places stay private.

Built by **Tejas** ([@nikamtejas](https://github.com/nikamtejas)) and **Pranali** ([@pranaliBmore](https://github.com/pranaliBmore)).

---

## ✨ Features

| Area | Features |
|---|---|
| 🗺️ Journey map | World map, route line from Day 1 to the last day, a color per day, trip replay, visited countries |
| 📔 Diary | One page per day with steps, timestamps, weather, photos and notes |
| 💰 Expenses | Categories, any currency, auto-conversion to your home currency, totals per day, trip and country, cost splitting |
| 🤖 AI writing | Captions, diary entries, blog posts and vlog descriptions suggested from photos |
| 🔒 Privacy | Public / Followers / Selected friends / Only me, city-only pins, hidden zones, delayed sharing, GPS stripped from photos |
| 👥 Social | Follow people or single trips, feed, likes, comments, notifications, share links |
| 🧳 Group trips | "Join my trip" invites (link, QR, username), open trips with join requests, roles, one shared map with a color per member, shared diary, split expenses + settle up, group chat, polls, shared packing list, opt-in live location |
| 🎉 Events | Meetups, group hikes, festivals and tours with date, place, capacity and RSVP (going / maybe / waitlist), discover events on the map, event chat, reminders, add to calendar, paid events later |
| 📍 Tracking | Automatic background route tracking, offline mode |
| 📕 Extras | PDF travel book, trip planner, templates, bucket list, nearby services |
| 💎 Later | Premium subscription, verified creators, paid trips (EUR) |

---

## 🧱 Tech stack

| Layer | Tool |
|---|---|
| App | Expo + React Native + TypeScript, Expo Router, NativeWind |
| Maps | MapLibre (`maplibre-react-native`) + OpenStreetMap |
| Places / services | Nominatim, Overpass API |
| Backend | Supabase: Postgres + PostGIS, Auth, Realtime, Edge Functions |
| Photos / videos | Cloudflare R2 (via signed URLs from an Edge Function) |
| State | TanStack Query (server), Zustand (local) |
| UI performance | FlashList, Reanimated, expo-image |
| AI | Gemini API (only called from Edge Functions) |
| Currency / weather | Frankfurter API / Open-Meteo |
| Builds | Expo EAS |
| Payments (later) | RevenueCat (in-app), Stripe + Stripe Connect (web) |
| Errors | Sentry |

---

## 🚀 Getting started

### Requirements

- Node.js LTS, Git, and the Expo Go app on your phone
- Docker Desktop (for local Supabase)
- Supabase CLI: `npm install -g supabase` (or use `npx supabase`)
- Xcode (Mac, iOS simulator) and/or Android Studio, optional
- Claude Code: `curl -fsSL https://claude.ai/install.sh | bash` (macOS/Linux) or `irm https://claude.ai/install.ps1 | iex` (Windows PowerShell)

### Setup

```bash
git clone https://github.com/nikamtejas/wanderlog.git
cd wanderlog
npm install
cp .env.example .env        # then fill in the values (ask your teammate privately)
npx supabase start          # local database in Docker
npx supabase db reset       # applies all migrations + seed data
npx expo start              # scan the QR code with Expo Go
```

MapLibre and background location need a **development build**, not Expo Go:

```bash
npx expo run:ios     # or: npx expo run:android
```

### Environment variables (`.env`)

```
EXPO_PUBLIC_SUPABASE_URL=
EXPO_PUBLIC_SUPABASE_ANON_KEY=
EXPO_PUBLIC_SENTRY_DSN=
```

Server-only secrets (Gemini, R2, Stripe, RevenueCat) live **only** in Supabase Edge Function secrets:
`npx supabase secrets set GEMINI_API_KEY=...`

**Never commit `.env` or paste keys into chat, issues or Claude Code prompts.** Share secrets with each other through a password manager (for example Bitwarden), not WhatsApp or email.

---

## 🤝 Working together (2 GitHub accounts)

### One-time setup

1. **Tejas** (@nikamtejas, repo owner) creates the repo `wanderlog` (private) and goes to *Settings → Collaborators → Add people* to invite **@pranaliBmore** with **Write** access.
2. **Pranali** accepts the invite and clones the same repo. Don't fork it.
3. Protect `main`: *Settings → Branches → Add rule* → require a pull request with **1 approval** before merging.
4. Both join the same **Supabase organization** (*Organization → Team → Invite*), and the same **Expo organization** for EAS builds.
5. Each person sets their own Git identity inside the project folder, using the email linked to their GitHub account:
   ```bash
   # Tejas
   git config user.name "Tejas"
   git config user.email "<email on @nikamtejas GitHub>"

   # Pranali
   git config user.name "Pranali"
   git config user.email "<email on @pranaliBmore GitHub>"
   ```

### Daily workflow

```bash
git checkout main && git pull
git checkout -b feature/<short-name>     # e.g. feature/expenses-totals
# ... work with Claude Code ...
git add . && git commit -m "feat(expenses): add totals per country"
git push -u origin feature/<short-name>
# open a Pull Request on GitHub → teammate reviews → squash & merge
```

**Rules**

- Never push directly to `main`. Every change goes through a pull request.
- Keep pull requests small (one feature or fix, ideally under 400 lines).
- Review each other's PRs within 24 hours. Test the branch on your phone before approving.
- Pull `main` every morning, and before creating a database migration.
- Use GitHub Issues + a GitHub Projects board (To do / In progress / Review / Done) to track who does what.

### Branch and commit names

| Type | Branch | Commit |
|---|---|---|
| Feature | `feature/trip-replay` | `feat(map): add trip replay animation` |
| Bug fix | `fix/expense-rounding` | `fix(expenses): round converted amounts` |
| Database | `db/add-follows-trips` | `db: add follows_trips table and RLS` |
| Docs / setup | `chore/eas-config` | `chore: configure EAS builds` |

### Database migrations (avoid conflicts!)

- Create migrations only with `npx supabase migration new <name>`, which gives each one a unique timestamp.
- **Only one open database PR at a time.** Say "I'm changing the schema" in your chat first.
- Always run `npx supabase db reset` after pulling, to apply new migrations locally.
- Never edit a migration that is already merged. Write a new one instead.
- After changing the schema, regenerate types: `npx supabase gen types typescript --local > src/types/database.ts`

### Who owns what (adjust as you like)

Each person owns features end to end (database → logic → UI), which keeps merge conflicts low.

| Phase | Tejas | Pranali |
|---|---|---|
| Setup | Repo, Supabase, CLAUDE.md, CI | Design system, theme, fonts, app shell UI |
| V1 | Trips + steps, journey map | Daily diary + timeline, expenses + currency |
| V2 | Location privacy + RLS tests, photo upload to R2 | AI writing assistant, trip replay + story page |
| V3 | Following (people + trips), notifications, **group trips: members, roles, invites, join requests, RLS** | Profiles, feed, likes, comments, share links, **group trip UI: shared map, chat, polls, split expenses** |
| V4 | Background tracking + offline sync, **opt-in live location for groups** | Travel book PDF, planner, templates, nearby, **events: create, RSVP, discover, event chat** |
| V5–V6 | Payments, RevenueCat, Stripe | Paywall UI, creator dashboard |
| Always | Review Pranali's PRs | Review Tejas's PRs |

Shared folders like `src/components/ui/` and `src/lib/` should get a short heads-up message before you change them.

---

## 📁 Project structure

```
wanderlog/
├── CLAUDE.md                 # rules Claude Code follows
├── README.md
├── SETUP.md                  # first-day setup for Tejas & Pranali
├── PROMPTS.md                # Claude Code prompts per person and phase
├── app/                      # Expo Router screens
│   ├── (auth)/
│   └── (tabs)/               # map, trips, add, feed, profile
├── src/
│   ├── components/ui/        # shared design system (buttons, cards, sheets)
│   ├── features/             # one folder per feature
│   │   ├── trips/  steps/  map/  diary/  expenses/
│   │   ├── media/  ai/  privacy/  social/  tracking/
│   │   ├── groups/  events/  chat/
│   ├── lib/                  # supabase client, api helpers, utils
│   ├── hooks/
│   └── types/                # generated database types
├── supabase/
│   ├── migrations/
│   ├── functions/            # Edge Functions (ai-write, r2-upload, push, webhooks)
│   └── seed.sql
└── .github/workflows/        # typecheck, lint, tests on every PR
```

---

## 🧪 Scripts

| Command | What it does |
|---|---|
| `npx expo start` | Start the dev server |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint + Prettier |
| `npm test` | Unit tests (Jest) |
| `npx supabase db reset` | Reset local DB with migrations + seed |
| `eas build --profile preview --platform all` | Test builds for phones |

---

## 🗺️ Roadmap

- [ ] **V1**: Trips, steps, journey map, daily diary, expenses
- [ ] **V2**: Photos (R2), AI writing, privacy controls, trip replay
- [ ] **V3**: Profiles, follow people/trips, feed, likes, comments, notifications, share links, group trips (join my trip, shared map, chat, polls, split expenses)
- [ ] **V4**: Background tracking, offline mode, travel book, planner, vlogs, nearby services, events (meetups, RSVP, discover on map), group live location
- [ ] **V5**: Wanderlog Premium
- [ ] **V6**: Verified creators, paid trips, payouts

---

## 💬 Support

Questions or bugs: open a GitHub Issue with steps to reproduce, screenshots and device info.

## 📄 License

Private project. All rights reserved by the authors.