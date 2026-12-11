# High-Rollers Bowling League PWA

A mobile-first Progressive Web App (PWA) for managing the **High-Rollers Bowling League** (Singles & Doubles) and tracking personal ten-pin bowling performance. Designed to deploy cleanly on **Netlify (free tier)** + **Supabase (free tier)**.

## Features

- **Home Dashboard**: Current season placement & progress bar, overdue ("behind in games") alert with one-tap catch-up booking, current round matchup & result status, today's booked/live games, personal trend chart, recent scores from followed bowlers, pinned announcements, and event RSVPs.
- **League & Tournaments**: Switch between Active, Registration, and Completed seasons; full standings table (scratch or configurable handicap); round-by-round match schedule; season entry & self-organized doubles teams (create team, invite code, or "Looking for partner" listing); game booking & RSVPs.
- **Score Logging & AI Scoresheet Scanning**:
  - **Scan Sheet**: Upload/camera capture of printed alley scoresheets parsed via Gemini Vision (`supabase/functions/scan-scoresheet`) with multi-bowler row selection and manual confirmation.
  - **Quick Score** & **Interactive 10-Frame Scorecard Grid** with standard ten-pin scoring.
- **Clubhouse Newsfeed & Challenges**: Alley photo posts, match recaps, likes, comments, player following, and 1v1 / 2v2 / casual challenges outside of league play.
- **Admin Control Center**: Create Singles/Doubles seasons (Scratch or Handicap, entry fee), generate balanced round-robin schedules, track Paid/Unpaid/Waived entry fees, promote admins, and publish announcements/events.
- **Built-in Local Demo Mode**: Runs immediately with zero backend configuration, complete with an account switcher (`Alex Mercer (admin)` / `Sam Chen (player)` / others) persisted in `localStorage`.

---

## Local Development (Demo Mode)

```bash
npm install
npm run dev
```

Open the local URL shown by Vite. Use the account switcher pill in the top bar to switch between **Alex Mercer (admin)** and **Sam Chen (player)** (who has an overdue Round 4 match to test the behind-in-games alert).

---

## Live Production Setup (Supabase + Netlify)

### 1. Supabase Database & Auth
1. Create a free project on [Supabase](https://supabase.com).
2. Open the **SQL Editor** and execute all migrations in `supabase/migrations/` in order (`001_initial_schema.sql`, then `002_match_proposals.sql`).
3. In **Authentication → Providers**, keep Email/Password enabled.
4. After signing up your first user, promote yourself to admin in the SQL Editor:
   ```sql
   UPDATE public.profiles SET role = 'admin' WHERE email = 'your-email@example.com';
   ```

### 2. Printed Scoresheet Scanning (Gemini Vision Edge Function)
Deploy the Edge Function and attach a Google Gemini API key:

```bash
supabase functions deploy scan-scoresheet
supabase secrets set GEMINI_API_KEY=your_gemini_api_key
```

### 3. Environment Variables
Copy `.env.example` to `.env` (or add these in Netlify Site Settings → Environment variables):

```env
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

### 4. Deploy to Netlify (Free Tier)
1. Push this repository to GitHub/GitLab.
2. In Netlify, click **Add new site → Import an existing project**.
3. Netlify reads `netlify.toml` automatically (`npm run build`, publish directory `dist`, SPA redirect rules, and service-worker cache headers).
4. Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Netlify environment variables and deploy.

---

## Scripts

- `npm run dev` — Start Vite dev server
- `npm test` — Run Vitest unit tests (`src/lib/bowling.test.ts`)
- `npm run build` — Type-check (`tsc --noEmit`) and build production PWA bundle (`dist/`)
- `npm run preview` — Preview production build locally
# high-rollers
