# 🐾 OpenClaw Dashboard

**Deploy AI-powered Telegram bots in 60 seconds.** No servers. No SSH. No DevOps.

OpenClaw is a platform that lets users sign up, paste their Telegram bot token, configure an AI personality, and launch a live bot with one click. This repository is the **web dashboard** — the Next.js frontend + API layer that deploys to Vercel.

---

## Tech Stack 

| Layer | Technology |
|-------|-----------|
| Framework | [Next.js 16](https://nextjs.org/) (App Router, Server Components) |
| Language | TypeScript (strict mode) |
| Styling | [Tailwind CSS v4](https://tailwindcss.com/) |
| Auth & Database | [Supabase](https://supabase.com/) (PostgreSQL + Auth + RLS) |
| Deployment | [Vercel](https://vercel.com/) |
| Bot Infrastructure | Google Cloud VM + PM2 (separate repo) |

---

## Architecture

```
User → Vercel (Next.js Dashboard)
         ├── Supabase (Auth + Database)
         └── GCP VM (Bot Manager API → PM2 → Telegram Bot Processes)
```

The dashboard communicates with a **Bot Manager API** running on a GCP VM. That service uses PM2 to spawn and manage individual bot processes. Each bot connects to Telegram via long polling and uses the Gemini API for AI responses.

**This repo is only the dashboard.** The Bot Manager (PROJECT 1) is a separate service.

---

## Getting Started

### Prerequisites

- [Node.js 22+](https://nodejs.org/)
- A [Supabase](https://supabase.com/) project
- A running Bot Manager API on GCP (see the multi-tenant guide)

### 1. Clone & Install

```bash
git clone https://github.com/Capmus-Team/openclaw-dashboard.git
cd openclaw-dashboard
npm install
```

### 2. Set Up Environment Variables

Copy the example file and fill in your values:

```bash
cp .env.example .env.local
```

See [Environment Variables](#environment-variables) below for details on each value.

### 3. Set Up the Database

Run the SQL migration in your Supabase project's SQL Editor:

```bash
# Copy the contents of this file into Supabase SQL Editor and run it:
supabase/migrations/001_initial_schema.sql
```

This creates the `profiles`, `bots`, and `bot_logs` tables with Row Level Security policies and an auto-profile trigger on signup.

### 4. Run the Dev Server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to see the app.

---

## Environment Variables

| Variable | Description | Where to Find |
|----------|------------|---------------|
| `NEXT_PUBLIC_SUPABASE_URL` | Your Supabase project URL | Supabase Dashboard → Settings → API Keys |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable key (safe for browser) | Supabase Dashboard → Settings → API Keys → Publishable key |
| `SUPABASE_SECRET_KEY` | Supabase secret key (server-side only) | Supabase Dashboard → Settings → API Keys → Secret key |
| `BOT_HOST_URL` | URL of the Bot Manager API on your GCP VM | e.g., `https://bothost.openclaw.com` |
| `BOT_HOST_API_KEY` | Shared secret to authenticate dashboard → Bot Manager calls | Generate a long random string |
| `CRON_SECRET` | Required secret for Vercel Cron authentication (startup fails if missing) | Generate a long random string |
 
> **Security:** `SUPABASE_SECRET_KEY`, `BOT_HOST_API_KEY`, and `CRON_SECRET` are server-side only. Never prefix them with `NEXT_PUBLIC_`.

---

## Project Structure

```
src/
├── app/
│   ├── api/
│   │   ├── bots/
│   │   │   ├── create/route.ts          # POST — Create a new bot
│   │   │   └── [botId]/action/route.ts  # POST — Start/Stop/Restart/Delete
│   │   └── cron/health/route.ts         # GET  — Health check (Vercel Cron)
│   ├── dashboard/
│   │   ├── page.tsx                     # Bot management dashboard
│   │   └── create/page.tsx              # Create a new bot form
│   ├── signup/page.tsx                  # Sign up + launch first bot
│   ├── layout.tsx                       # Root layout (Navbar + Footer)
│   ├── page.tsx                         # Landing page
│   └── globals.css                      # Tailwind + custom theme
├── components/
│   ├── ui/          # Button, Input, Card, Badge, Modal, Toast, Skeleton
│   ├── layout/      # Navbar, Footer
│   ├── dashboard/   # BotCard, BotConfigForm
│   ├── auth/        # SignupForm, TokenInstructions
│   └── landing/     # Hero, HowItWorks, Features, CTA
├── lib/
│   ├── bot-host.ts            # HTTP client for the GCP Bot Manager
│   ├── supabase-browser.ts    # Supabase client (browser)
│   └── supabase-server.ts     # Supabase client (server + admin)
├── hooks/
│   └── use-toast.ts           # Toast notification hook
├── types/
│   └── index.ts               # Shared TypeScript interfaces
├── utils/
│   └── index.ts               # Helpers (cn, formatDate, validation, etc.)
└── proxy.ts                   # Auth proxy (session refresh + route protection)
```

---

## Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start dev server with Turbopack |
| `npm run build` | Production build |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint |

---

## Deployment

### Vercel

1. Push this repo to GitHub
2. Import it in [Vercel](https://vercel.com/)
3. Add all environment variables (see table above)
4. Deploy

The `vercel.json` configures a cron job that calls `/api/cron/health` every 5 minutes to sync bot statuses between the GCP VM and Supabase. Requests must include `Authorization: Bearer <CRON_SECRET>`.

---

## License

Private — Capmus Team.
