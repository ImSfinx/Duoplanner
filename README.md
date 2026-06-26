# DuoPlanner

Private realtime planning app for exactly two business partners.

## Stack

- Next.js 15 (App Router)
- TypeScript + Tailwind CSS + shadcn/ui-style components
- Framer Motion + Lucide icons
- Supabase Auth + Database + Realtime
- Netlify deployment target

## Setup

1. Install dependencies:

```bash
npm install
```

2. Copy env file and set credentials:

```bash
cp .env.example .env
```

(`.env.local` also works in Next.js, but this project docs use `.env`.)

Required vars:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

3. Run SQL schema from `supabase/schema.sql` in Supabase SQL Editor.
4. Run `supabase/create-auth-users.sql` to create/update the two login users:
   - `trae` / `Lockedin`
   - `kaspar` / `Lockedin`
5. Run dev server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Authentication behavior

- Login uses `username + password`.
- Username is mapped internally to configured partner emails in `lib/constants.ts`.
- Unknown usernames return `Invalid username.`
- No registration and no forgot-password page are implemented.

## Features

- Realtime dashboard (today/upcoming/countdown/stats).
- Monthly calendar with day-level session indicators.
- Session create/edit/delete with creator ownership controls.
- Per-user attendance status updates in realtime.
- Shared notes with autosave and live sync.
- Responsive dark premium glassmorphism UI.

## Deploy to Netlify

- `netlify.toml` is included.
- Build command: `npm run build`.
- Add Supabase environment variables in Netlify dashboard.

