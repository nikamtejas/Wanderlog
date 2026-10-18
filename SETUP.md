# SETUP.md — First-day setup for Tejas & Pranali

Follow this once, in order. Steps marked **🅃 Tejas** or **🄿 Pranali** are done by that person only. **🤝 Both** means each of you does it on your own computer.

Repo: `github.com/nikamtejas/wanderlog` · Owner: **Tejas (@nikamtejas)** · Collaborator: **Pranali (@pranaliBmore)**

---

## Part 1 — Install tools (🤝 Both, ~30 min)

- [ ] **Node.js LTS** from nodejs.org → check: `node -v`
- [ ] **Git** → check: `git --version`
- [ ] **Docker Desktop** (needed for local Supabase) → start it once
- [ ] **VS Code** (recommended)
- [ ] **Expo Go** app on your phone
- [ ] Optional: **Xcode** (Mac only, iOS simulator), **Android Studio** (Android emulator)
- [ ] **Claude Code**
  - macOS / Linux / WSL: `curl -fsSL https://claude.ai/install.sh | bash`
  - Windows PowerShell: `irm https://claude.ai/install.ps1 | iex`
  - Open a new terminal → `claude --version` → run `claude` once and log in
- [ ] **EAS CLI**: `npm install -g eas-cli`

## Part 2 — Accounts (🤝 Both)

- [ ] GitHub account (you have them: @nikamtejas, @pranaliBmore)
- [ ] Supabase account (sign in with GitHub)
- [ ] Expo account (expo.dev)
- [ ] Cloudflare account (for R2 photo storage later)
- [ ] A shared password manager vault (e.g. Bitwarden free, "Wanderlog" collection) for all keys. **Never share keys over WhatsApp, email or chat.**

## Part 3 — Create the project (🅃 Tejas)

1. On GitHub, create a **private** repo `wanderlog` (no template, no README — we add our own).
2. On your computer:
   ```bash
   mkdir wanderlog && cd wanderlog
   git init
   # put README.md, CLAUDE.md, SETUP.md and PROMPTS.md in this folder
   git config user.name "Tejas"
   git config user.email "<email on @nikamtejas GitHub>"
   ```
3. Start Claude Code in the folder: `claude`
4. Type `run T-0.1` (creates the Expo app). Test it on your phone with Expo Go.
5. Commit and push it yourself, using the commit message Claude suggested:
   ```bash
   git add .
   git commit -m "chore: initial Expo app setup"
   git branch -M main
   git remote add origin https://github.com/nikamtejas/wanderlog.git
   git push -u origin main
   ```
6. On GitHub → **Settings → Collaborators → Add people** → invite **@pranaliBmore** (Write access).
7. **Settings → Branches → Add branch protection rule** for `main`:
   - Require a pull request before merging
   - Require 1 approval
   - Require status checks to pass (after CI exists)
8. **Supabase**: create an organization "Wanderlog", project `wanderlog-dev`, region **Frankfurt (eu-central-1)**. Save the database password in the shared vault. Invite Pranali: *Organization → Team → Invite*.
9. **Expo**: create an organization "wanderlog" and invite Pranali.
10. Add the Supabase URL and anon key to the shared vault.
11. Paste **Prompt T-0.2** (Supabase + core schema) and **Prompt T-0.3** (CI) from PROMPTS.md, each on its own branch with a pull request.
12. Message Pranali: "Setup PR merged — you can clone now." ✅

## Part 4 — Join the project (🄿 Pranali)

1. Accept the GitHub invite (email or github.com/notifications), the Supabase invite and the Expo invite.
2. Clone and set your identity:
   ```bash
   git clone https://github.com/nikamtejas/wanderlog.git
   cd wanderlog
   git config user.name "Pranali"
   git config user.email "<email on @pranaliBmore GitHub>"
   npm install
   cp .env.example .env     # fill in values from the shared vault
   npx supabase start       # Docker must be running
   npx supabase db reset
   npx expo start           # scan QR with Expo Go
   ```
3. Start Claude Code in the folder: `claude`
4. Paste **Prompt P-0.1** (check the project) from PROMPTS.md, then **P-0.2** (design system).
5. Message Tejas: "I'm set up and working on the design system." ✅

## Part 5 — How we work every day (🤝 Both)

| When | What |
|---|---|
| Start of day | **You:** `git checkout main && git pull && git checkout -b <branch>` · **Claude:** `run S-1` (shows what the other person merged, checks health) |
| While working | One prompt per feature from PROMPTS.md. Test on your phone. |
| Feature done | **Claude:** `run S-2` (checks + suggested commit message and PR text) · **You:** commit, push, open the PR on GitHub |
| Teammate's PR | **You:** `git fetch && git checkout <their-branch>` · **Claude:** `run S-3` · **You:** test on your phone, approve or comment on GitHub |
| Schema change | Message first: "I'm changing the schema." Only one open DB PR at a time. |
| Merge conflict | Paste **Prompt S-4** (resolve conflict) |
| End of week | 15-min call: demo, update the GitHub Projects board, pick next week's prompts |

Claude never commits, pushes, pulls, switches branches or opens PRs. You both do all Git yourselves.

## Part 6 — GitHub board (🅃 Tejas, 5 min)

GitHub → **Projects → New project → Board** "Wanderlog". Columns: *To do · In progress · Review · Done*. Create one issue per prompt from PROMPTS.md and assign it to the owner. Link PRs with `Closes #<issue>`.

---

**Golden rules:** never push to `main` · small PRs · one schema PR at a time · secrets only in the vault and `.env` · test on a real phone before approving.
