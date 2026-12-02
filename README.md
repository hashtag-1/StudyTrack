# CSIT Exam Tracker

A mobile-friendly study tracker for BSc CSIT (Semester 6 syllabus included). Track each subtopic through **Not Started → Completed → 1st → 2nd → 3rd revision**, plan daily study, follow an automatic revision schedule, and see analytics. Data is stored per user in Supabase with Google sign-in, so it follows you across devices.

**Stack:** React 18 · TypeScript · Vite · Tailwind CSS · Supabase (Auth, Postgres, RLS) · Vercel-ready.

## Quick start
```bash
npm install
cp .env.example .env.local      # fill in the two Supabase values
npm run dev
```

## 1. Create the Supabase project
1. Create a project at supabase.com. Copy **Project URL** and the **anon public** key (Settings → API) into `.env.local`. Never use the service-role key in this app.
2. **Run the SQL**, in order, in the SQL editor (or `supabase db push`):
   `supabase/migrations/0001_schema.sql` → `0002_functions.sql` → `0003_rls.sql`.
3. Optional: run `supabase/seed/syllabus.sql` (read-only mirror of the syllabus for SQL reporting). The app does not depend on it.

## 2. Enable Google sign-in
1. Google Cloud Console → APIs & Services → Credentials → **OAuth client ID** (Web).
   Authorised redirect URI: `https://<your-project-ref>.supabase.co/auth/v1/callback`.
2. Supabase → Authentication → Providers → **Google**: paste Client ID/Secret and enable.
3. Supabase → Authentication → URL Configuration: set **Site URL** to your deployed URL and add `http://localhost:5173` and your Vercel URL to **Redirect URLs**.

## 3. Deploy to Vercel
Import the GitHub repo, framework preset **Vite**, add env vars `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, deploy. `vercel.json` already rewrites all routes to the SPA.

## Scripts
| Command | What it does |
|---|---|
| `npm run dev` / `build` / `preview` | Vite dev server / production build / preview |
| `npm test` | Unit, syllabus, app-flow and database (PGlite) tests |
| `npm run typecheck`, `npm run lint` | TypeScript and ESLint |
| `npm run syllabus:validate` | Validate `/syllabus` (unique IDs, structure) |
| `npm run syllabus:seed` | Regenerate `supabase/seed/syllabus.sql` |

## How it works
- **Syllabus** is JSON in `/syllabus` (see `syllabus/README.md`); adding a semester needs no code changes.
- **Progress** rows reference syllabus items by stable text IDs *without foreign keys*, so editing or removing syllabus entries can never delete progress.
- **Stage changes** go through the `set_topic_stage` Postgres function: one transaction updates progress and writes `revision_history`, with an idempotency key (retries never duplicate history), a no-op guard, and a version check for stale updates from another device.
- **Revision schedule**: after Completed / 1st / 2nd revision the next revision is scheduled 1 / 3 / 7 days later (configurable in Settings). The Revision Center is driven only by stage and date, independent of the daily planner.
- **Daily planner**: tomorrow's plan becomes today's list when the date rolls over. Marking a topic studied updates *last studied* but never its revision stage. Unfinished items can be carried forward.
- **Readiness score** (Analytics explains it in-app): 40% completion + 35% revision progress + 25% confidence, averaged over *all* subtopics weighted by priority (High 3, Medium 2, Low 1), so unstarted topics never inflate it.
- **Saving**: changes apply instantly, are written to Supabase one at a time, retry on network errors, and the header shows *Saving… / Saved / N not saved · Retry*. "Saved" appears only after the backend confirms.
- **Security**: Row Level Security on every user table (`user_id = auth.uid()`); syllabus mirror is read-only; only the anon key ships to the browser.
- **Backup**: Settings → export/import JSON. Import validates the file, never overwrites newer server records, and ignores duplicates.

## Known limitations
- The semester 6 syllabus was taken from the text you supplied. Its curriculum version is not stated there, so it is flagged **needs manual verification**; original spellings (e.g. "Vickery", "mechinaism") are preserved.
- Failed writes are retried in memory; closing the tab while offline loses an unsent change. A rare cross-device conflict is resolved by reloading the latest data.
- Live Google sign-in and Supabase were not exercised in the build environment (no credentials). The SQL runs against real Postgres (PGlite) in tests; the UI flows run against an in-memory backend.
