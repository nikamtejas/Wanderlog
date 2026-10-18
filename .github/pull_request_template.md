<!-- Title: Conventional Commit style, e.g. "feat(map): add trip replay". Link the issue below. -->

Closes #

## What changed

-

## How to test on a phone

1.

## Screenshots / screen recording

<!-- Before/after for any UI change. Delete if not a UI change. -->

## Database migrations

- [ ] No migrations
- [ ] New migration(s): run `npx supabase db reset`, then regenerate types (`npx supabase gen types typescript --local > src/types/database.ts`)
- [ ] I said "I'm changing the schema" first, and this is the only open DB PR

## New env vars or manual steps

<!-- e.g. new EXPO_PUBLIC_* var, Edge Function secret, Supabase dashboard setting. Never paste values. -->

None

## Definition of done (CLAUDE.md)

- [ ] `npm run typecheck` passes
- [ ] `npm run lint` passes
- [ ] `npm test` passes, with tests for business logic (expenses, currency, privacy, follows)
- [ ] DB changes: RLS tests pass (`npx supabase test db`) and a second user cannot see private data
- [ ] Loading, empty and error states handled; text goes through the strings file
- [ ] Tested on a real phone
- [ ] Under ~400 changed lines (excluding generated files), or explained why not
