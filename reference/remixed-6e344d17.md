# OpenClaw Dashboard — Cursor AI Build Prompt

## Project Scope

Build **PROJECT 2: openclaw-dashboard/** — a Next.js web platform that offers AI-as-a-Service. This is the frontend + API layer that deploys to Vercel. **Do NOT build PROJECT 1 (openclaw-bot-host/)**, but be aware of it as context for how the dashboard communicates with the bot infrastructure.

---

## What This Platform Does

OpenClaw is a platform that lets users deploy a custom AI-powered Telegram bot in under a minute — no servers, no SSH, no DevOps. Users sign up, paste their Telegram bot token, configure a personality prompt, and click one button. The platform handles everything: provisioning, process management, and lifecycle control. Think of it as "Heroku for Telegram AI bots."

### Core Value Proposition
- **Zero infrastructure setup** — no server provisioning, no SSH, no Docker, no CLI
- **60-second deployment** — sign up → paste bot token → launch
- **Full lifecycle management** — start, stop, restart, delete bots from a dashboard
- **AI personality customization** — users define how their bot behaves via a system prompt

---

## Tech Stack

- **Framework:** Next.js 16 (latest stable — use App Router exclusively, Server Components by default, `"use client"` only when necessary)
- **Database & Auth:** Supabase (PostgreSQL + Auth + Row Level Security)
- **Styling:** Tailwind CSS v4 (utility-first, no component libraries unless explicitly needed)
- **Deployment target:** Vercel
- **Language:** TypeScript (strict mode)

> **Important:** Use `context7` MCP to read the latest documentation for Next.js, Supabase, and Tailwind CSS before writing any code. Do not rely on outdated patterns.

---

## Context: PROJECT 1 — openclaw-bot-host/ (DO NOT BUILD)

This runs on a Google Cloud VM (e2-standard-4 · 4 vCPU · 16GB RAM). It is a standalone Express API on port 4000 that uses PM2 to manage individual bot processes. Each bot runs as an isolated Node.js process (`bot-runner.ts`) that connects to Telegram via long polling and uses the Gemini API for AI responses.

**Bot Manager API endpoints (hosted on GCP VM):**
```
POST   /bots/start     → pm2 start bot (expects: botId, telegramToken, personality, etc.)
POST   /bots/stop      → pm2 stop bot
POST   /bots/restart   → pm2 restart bot
DELETE /bots/:id        → pm2 delete bot
GET    /bots/status     → pm2 list all bots with status
```

The dashboard (PROJECT 2) communicates with this Bot Manager via HTTP calls. The base URL is stored in `BOT_HOST_URL` env variable (e.g., `https://bothost.openclaw.com`). All requests from the dashboard to the Bot Manager must include an `Authorization` header with a shared secret stored in `BOT_HOST_API_KEY`.

**You are only building the dashboard that calls these endpoints — not the endpoints themselves.**

---

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│  VERCEL (Frontend + API)                                    │
│                                                             │
│  Next.js 16 App                                             │
│  ├── /signup         → User creates account                 │
│  ├── /dashboard      → Manage bots                          │
│  ├── /api/bots/create  → Insert bot row in Supabase         │
│  ├── /api/bots/[id]/config → Update bot config              │
│  └── /api/bots/[id]/action → Start/Stop/Delete bot          │
│         │                                                   │
│         │  API calls via HTTP                                │
│         ▼                                                   │
│  ┌────────────────────────────────────────────────────────┐ │
│  │  Google Cloud VM  (ONE server, all bots)               │ │
│  │  Bot Manager Service (Express API on port 4000)        │ │
│  │  PM2 Process Manager — spawns individual bot processes  │ │
│  └────────────────────────────────────────────────────────┘ │
│                                                             │
│  ┌──────────────┐                                           │
│  │  Supabase     │  ← Single source of truth                │
│  │  ├── profiles │                                          │
│  │  ├── bots     │  (config, status, which server)          │
│  │  └── bot_logs │                                          │
│  └──────────────┘                                           │
└─────────────────────────────────────────────────────────────┘
```

---

## File Structure (PROJECT 2 Only)

```
openclaw-dashboard/
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── bots/
│   │   │   │   ├── create/route.ts
│   │   │   │   └── [botId]/action/route.ts
│   │   │   └── cron/health/route.ts
│   │   ├── signup/page.tsx
│   │   ├── dashboard/page.tsx
│   │   ├── layout.tsx
│   │   └── page.tsx          # Landing / marketing page
│   ├── components/
│   │   ├── ui/               # Reusable primitives (Button, Input, Card, Badge, Modal, etc.)
│   │   ├── layout/           # Navbar, Sidebar, Footer, PageWrapper
│   │   ├── dashboard/        # BotCard, BotStatusBadge, BotActionButtons, BotConfigForm
│   │   ├── auth/             # SignupForm, LoginForm, AuthGuard
│   │   └── landing/          # Hero, Features, HowItWorks, CTA sections
│   ├── lib/
│   │   ├── bot-host.ts       # HTTP client to GCP Bot Manager (typed request/response)
│   │   ├── supabase-server.ts
│   │   └── supabase-browser.ts
│   ├── hooks/                # Custom React hooks (useBot, useAuth, useToast, etc.)
│   ├── types/                # Shared TypeScript interfaces and types
│   └── utils/                # Helper functions (formatDate, validateToken, cn(), etc.)
├── vercel.json
├── .env.local
├── package.json
├── tailwind.config.ts
└── tsconfig.json
```

---

## Full User Flow (Build Exactly This)

### Flow 1: Sign Up & Launch Bot
1. User visits `/signup`
2. Fills in: **email**, **password**, **bot name**, **Telegram bot token**, **personality prompt** (system prompt for the AI)
3. Above the token input, display a collapsible instruction card:

   > **How to get your bot token:**
   > 1. Open Telegram and search for **@BotFather**
   > 2. Start a chat and type `/newbot`
   > 3. Follow the prompts to name your bot and choose a username
   > 4. BotFather will send you a message containing your **bot token**
   > 5. Copy the entire token (it looks like `123456789:ABCdefGHIjklMNOpqrsTUVwxyz`)
   > 6. Paste it in the field below

4. Clicks **"Sign Up & Launch Bot"**
5. Frontend calls Supabase Auth → creates account + session
6. Frontend calls `POST /api/bots/create` with bot details
7. API route:
   - Validates input (token format, name length, prompt length)
   - Inserts bot row into Supabase `bots` table with status `"starting"`
   - Calls `POST {BOT_HOST_URL}/bots/start` with bot config
   - On success: updates bot status to `"running"` in Supabase
   - On failure: updates bot status to `"error"`, stores error message
8. User is redirected to `/dashboard` and sees their bot with a live status indicator

### Flow 2: Dashboard Management
- User sees all their bots as cards in a grid/list layout
- Each bot card displays: **bot name**, **status badge** (running/stopped/error/starting), **Telegram username**, **created date**, **uptime**
- Action buttons per bot: **Stop**, **Restart**, **Delete** (with confirmation modal), **Edit Config**
- Edit Config opens a panel/modal to update: bot name, personality prompt (NOT the token — token is immutable after creation for security)

### Flow 3: Health Check Cron
- `GET /api/cron/health` — called by Vercel Cron every 5 minutes
- Fetches bot statuses from the GCP Bot Manager (`GET {BOT_HOST_URL}/bots/status`)
- Compares with Supabase records and syncs any discrepancies
- Logs health check results to `bot_logs` table

---

## Database Schema (Supabase)

Generate the SQL migration file as well.

```sql
-- profiles table (extends Supabase Auth)
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  display_name TEXT,
  plan TEXT DEFAULT 'free' CHECK (plan IN ('free', 'pro', 'enterprise')),
  max_bots INTEGER DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- bots table
CREATE TABLE bots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  bot_name TEXT NOT NULL,
  telegram_token TEXT NOT NULL,       -- encrypted at rest via Supabase Vault or app-level encryption
  telegram_username TEXT,
  personality TEXT NOT NULL DEFAULT 'You are a helpful assistant.',
  status TEXT DEFAULT 'stopped' CHECK (status IN ('starting', 'running', 'stopped', 'error')),
  error_message TEXT,
  pm2_process_name TEXT,              -- e.g., "bot-{id}"
  last_health_check TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- bot_logs table
CREATE TABLE bot_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bot_id UUID REFERENCES bots(id) ON DELETE CASCADE,
  event TEXT NOT NULL,                -- 'started', 'stopped', 'error', 'health_check', 'restarted'
  message TEXT,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Row Level Security: users can only access their own data
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE bots ENABLE ROW LEVEL SECURITY;
ALTER TABLE bot_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can read own profile" ON profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can update own profile" ON profiles FOR UPDATE USING (auth.uid() = id);
CREATE POLICY "Users can read own bots" ON bots FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own bots" ON bots FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own bots" ON bots FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own bots" ON bots FOR DELETE USING (auth.uid() = user_id);
CREATE POLICY "Users can read own bot logs" ON bot_logs FOR SELECT USING (
  bot_id IN (SELECT id FROM bots WHERE user_id = auth.uid())
);
```

---

## Environment Variables (.env.local)

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=

# Bot Host (GCP VM)
BOT_HOST_URL=                    # e.g., https://bothost.openclaw.com
BOT_HOST_API_KEY=                # Shared secret for authenticating requests to Bot Manager

# Vercel Cron Secret
CRON_SECRET=
```

---

## Code Quality & Conventions

### General Principles
- **Clean, simple, modular** — every file should have a single clear responsibility
- **Flat over nested** — avoid deeply nested folder structures or component hierarchies
- **Explicit over implicit** — name things clearly, avoid magic strings, use TypeScript enums or const objects for status values
- **Small files** — if a file exceeds ~150 lines, split it into smaller composable pieces
- **No premature abstraction** — don't create a generic wrapper until you need it in 3+ places

### TypeScript
- Strict mode enabled (`"strict": true` in tsconfig)
- Define all API request/response shapes in `src/types/`
- Use `interface` for object shapes, `type` for unions and utility types
- No `any` — use `unknown` and narrow with type guards when the type is truly uncertain
- All API route handlers must validate input before processing (use Zod or manual validation)

### Component Patterns
- **Server Components by default** — only add `"use client"` when the component needs interactivity (event handlers, hooks, browser APIs)
- **Props interfaces** — define at the top of each component file, named `{ComponentName}Props`
- **Composition over configuration** — prefer composable components over components with many boolean props
- **Loading and error states** — every async component must handle loading, success, empty, and error states gracefully
- **No inline styles** — all styling via Tailwind utility classes

### API Routes
- All API routes must verify the user's Supabase session before processing
- Return consistent JSON response shapes: `{ success: boolean, data?: T, error?: string }`
- Use proper HTTP status codes (200, 201, 400, 401, 403, 404, 500)
- Log errors server-side but return generic error messages to the client (don't leak internal details)
- Rate limit sensitive endpoints (bot creation, bot actions)

### Security
- **Never expose Telegram tokens to the client** — tokens are only sent during creation and stored server-side
- **Validate bot token format** before sending to the Bot Manager (basic regex: `/^\d+:[A-Za-z0-9_-]{35}$/`)
- **All Bot Manager calls happen server-side** (in API routes, never from the browser)
- **RLS enforced on all tables** — even if the API validates ownership, RLS is the safety net
- **Sanitize personality prompts** — strip any HTML, limit length to 2000 characters
- **CSRF protection** — use SameSite cookies (Supabase handles this by default)

---

## UI/UX Design Specifications

### Theme: Dark Mode, Minimalist, Modern
- **Color palette:**
  - Background: deep neutral blacks/grays (`#0a0a0a`, `#111111`, `#1a1a1a`)
  - Surface/Cards: slightly elevated grays (`#1e1e1e`, `#252525`) with subtle borders (`#2a2a2a`)
  - Primary accent: a vibrant teal/cyan (`#00d4aa` or similar) — used sparingly for CTAs, active states, and key highlights
  - Text: white (`#ffffff`) for headings, soft gray (`#a0a0a0`) for secondary text
  - Status colors: green for running, amber/yellow for starting, red for error, gray for stopped
  - Danger actions (delete): red accent with confirmation step

### Typography & Spacing
- Use system font stack or Inter/Geist via `next/font`
- Generous whitespace — let the design breathe
- Clear visual hierarchy: large bold headings, medium subheadings, regular body text
- Consistent spacing scale using Tailwind's default spacing (4, 6, 8, 12, 16, 24)

### Interactions & Micro-animations
- Smooth page transitions (subtle fade-in on route change)
- Button hover/active states with slight scale or brightness shift
- Status badges with a subtle pulse animation for "running" state
- Skeleton loading placeholders while data is fetching (not spinners)
- Toast notifications for success/error feedback on bot actions (non-blocking, auto-dismiss)
- Confirmation modals for destructive actions (stop bot, delete bot) with clear warning text
- Form inputs with focus ring animations and inline validation feedback

### Layout & Responsiveness
- **Fully responsive** — mobile-first approach
- **Landing page (`/`):** Full-width sections — Hero with CTA, "How It Works" steps, Features grid, final CTA
- **Signup page (`/signup`):** Centered card layout, max-width ~480px, clean form with progressive disclosure (show token instructions as expandable/collapsible)
- **Dashboard (`/dashboard`):** Sidebar or top nav with user info, main content area with bot cards in a responsive grid (1 col mobile, 2 col tablet, 3 col desktop)
- Navigation: sticky top navbar with logo, navigation links, and user avatar/dropdown
- Mobile: hamburger menu or bottom sheet navigation

### Empty & Edge States
- **No bots yet:** Friendly empty state illustration or icon with "Launch your first bot" CTA
- **Bot in error state:** Clear error message display with "Retry" action
- **Loading:** Skeleton cards that match the shape of bot cards
- **Max bots reached (free plan):** Disabled "Create Bot" button with upgrade prompt

---

## Landing Page (`/`) Content Structure

### Hero Section
- **Headline:** "Deploy Your AI Telegram Bot in 60 Seconds"
- **Subheadline:** "No servers. No SSH. No DevOps. Just paste your bot token and go."
- **CTA Button:** "Get Started Free" → links to `/signup`
- Optional: animated terminal or dashboard mockup showing the simplicity

### How It Works Section (3 Steps)
1. **Create a Telegram Bot** — "Get your bot token from @BotFather in under a minute"
2. **Configure Your AI** — "Give your bot a personality with a custom system prompt"
3. **Launch & Go Live** — "Click one button and your bot is live on Telegram instantly"

### Features Section
- ⚡ **Instant Deployment** — Bot goes live in under 2 seconds
- 🤖 **Custom AI Personality** — Define exactly how your bot responds
- 📊 **Dashboard Control** — Start, stop, restart, and monitor from one place
- 🔒 **Secure by Default** — Encrypted tokens, isolated processes, zero shared state
- 🔄 **Auto Health Checks** — We monitor your bot and alert you if something's wrong
- 📱 **Works Everywhere** — Your Telegram bot works on mobile, desktop, and web

### Final CTA Section
- "Ready to launch your AI bot?" with signup button

---

## What NOT to Do
- Do NOT use any CSS-in-JS libraries (no styled-components, no Emotion)
- Do NOT install a full UI component library (no shadcn, no MUI, no Chakra) — build the minimal UI primitives needed in `components/ui/`
- Do NOT use Redux or Zustand — React Server Components + minimal client state is sufficient
- Do NOT add analytics, error tracking, or monitoring tools — those come later
- Do NOT implement billing/payments — the `plan` field exists for future use only
- Do NOT build a settings page, profile page, or any pages not listed in the file structure
- Do NOT over-engineer — this is an MVP. Build exactly what's described, nothing more
