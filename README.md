# Workout Ledger

A flexible, mobile-first personal workout recordbook & installable PWA built with Tailwind CSS, Vercel Serverless Functions, and **Neon PostgreSQL**, protected by a single passcode stored in environment variables.

Designed to adapt seamlessly as your training evolves — start with a floor-only bodyweight routine today, swap exercises mid-workout, or add weighted gym splits (`kg`/`lb`) anytime without losing or altering past logs.

## Highlights

- **Pre-seeded Floor-Only Room Plan (100% Editable):** Includes Day A (Chest Push), Day B (Arms & Pull), Day C (Core & Abs), Active Movement & Mobility (Friday), Sat–Fri weekly schedule, warm-up/cooldown checklists, form cues, and 4-week progression rules.
- **Flexible Day-to-Day Tracker:** Start today's scheduled split, swap to any routine, start a blank Freestyle workout, switch any exercise between **Bodyweight/Reps**, **Weighted (`kg`/`lb` × Reps)**, **Timed Hold (sec)**, or **Cardio (Dist + Min)** on the fly, and add 1-click **Gym Push / Pull / Legs / Cardio** templates whenever you transition to a gym.
- **Built-In Workout Timers (No Native App Needed):**
  - Auto-starting **Rest Countdown** (`-15s`, `+15s`, pause, skip, audio chime + Android vibration) when checking off sets.
  - Inline **Hold Stopwatch** right on timed exercises (e.g., Hollow Body Hold 20–40 sec) with target-range audio cues and 1-tap save.
  - **Tempo Pacer** (`3-1-1`, `4-1-1`, `3-0-3` audio metronome for strict eccentric tempo control).
  - **Screen Wake Lock** keeps your phone screen awake during workouts and timers, plus automatic local draft recovery so you never lose sets mid-session.
- **Recordbook History & Progress Analytics:** Monthly daily-rhythm spark-bars, focus split, searchable history ledger, **Weekly Check-In Tracker** with customizable benchmarks, all-time Exercise PR curves, and CSV + JSON export.

## Project Structure

- `public/` — Mobile-first installable PWA (`index.html`, `styles.css`, `sw.js`, `site.webmanifest`, Deep Pine icons, and modular `js/` controllers).
- `api/` — Vercel Serverless Functions:
  - `api/auth.js` — Passcode unlock (`POST`), session status (`GET`), and lock (`DELETE`) using signed `HttpOnly` cookies.
  - `api/bootstrap.js` — Single-round-trip initial sync for templates, sessions, check-ins, and settings.
  - `api/sessions.js` & `api/sessions/[id].js` — CRUD for logged workout sessions.
  - `api/templates.js` & `api/templates/[id].js` — CRUD for reusable split routines.
  - `api/checkins.js` & `api/checkins/[id].js` — CRUD for weekly check-in benchmarks.
  - `api/settings.js` — Preferences, weekly schedule mapping, custom benchmarks, and progression rules.
  - `api/health.js` — Neon PostgreSQL and auth configuration health check.
- `db/schema.sql` — Idempotent Neon PostgreSQL schema (`workout_templates`, `workout_sessions`, `weekly_checkins`, `workout_settings`).
- `scripts/init-db.mjs` — Applies the schema and seeds the starter plan directly against `DATABASE_URL`.
- `scripts/dev-server.mjs` — Zero-dependency local development server.

## Environment Variables

Copy `.env.example` to `.env.local` for local development, and configure the same variables in Vercel (**Project Settings -> Environment Variables**):

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Neon PostgreSQL connection string (`postgresql://...?sslmode=require`) |
| `LEDGER_PASSCODE` | Yes | Passcode used to unlock your ledger |
| `SESSION_SECRET` | Optional | Extra 32+ character random string mixed into session cookie signing |

## Local Development

```bash
npm install
npm run db:init
npm run dev
```

Open `http://localhost:3000` (or set `PORT=3001` if running alongside Expense Ledger).

Run tests:

```bash
npm test
```

## Installing on Your Phone (PWA)

1. Deploy to Vercel with your dedicated Neon `DATABASE_URL` and `LEDGER_PASSCODE`.
2. Open your deployed URL on your phone:
   - **Android (Chrome):** Tap the **Install** button in the top bar (or Chrome menu → **Install app / Add to Home screen**).
   - **iOS (Safari):** Tap the **Share** button → **Add to Home Screen**.
3. Launch from your home screen for full-screen standalone mode, Wake Lock, and built-in rest/hold/tempo timers — synced live with your PC browser via Neon PostgreSQL.
