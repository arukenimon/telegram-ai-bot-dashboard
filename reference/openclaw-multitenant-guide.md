# OpenClaw Bot-as-a-Service: Multi-Tenant Architecture Guide

## Architecture Overview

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
│         │  API calls via SSH or HTTP                         │
│         ▼                                                   │
│  ┌────────────────────────────────────────────────────────┐ │
│  │  Google Cloud VM  (ONE server, all bots)               │ │
│  │  e2-standard-4 · 4 vCPU · 16GB RAM                    │ │
│  │                                                        │ │
│  │  ┌─────────────────────────────────────────────────┐   │ │
│  │  │  Bot Manager Service (Express API on port 4000) │   │ │
│  │  │  ├── POST /bots/start   → pm2 start bot         │   │ │
│  │  │  ├── POST /bots/stop    → pm2 stop bot          │   │ │
│  │  │  ├── POST /bots/restart → pm2 restart bot        │   │ │
│  │  │  ├── DELETE /bots/:id   → pm2 delete bot         │   │ │
│  │  │  └── GET  /bots/status  → pm2 list all bots      │   │ │
│  │  └─────────────────────────────────────────────────┘   │ │
│  │                                                        │ │
│  │  ┌─── PM2 Process Manager ──────────────────────────┐  │ │
│  │  │  bot-abc123  (user A's bot)  ......... 50MB RAM  │  │ │
│  │  │  bot-def456  (user B's bot)  ......... 50MB RAM  │  │ │
│  │  │  bot-ghi789  (user C's bot)  ......... 50MB RAM  │  │ │
│  │  │  bot-jkl012  (user D's bot)  ......... 50MB RAM  │  │ │
│  │  │  ...                                             │  │ │
│  │  │  bot-xyz999  (user N's bot)  ......... 50MB RAM  │  │ │
│  │  └──────────────────────────────────────────────────┘  │ │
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

**How it works:** User signs up on Vercel → API inserts a bot record into Supabase →
Vercel calls the Bot Manager API on your GCP VM → Bot Manager uses PM2 to spawn
a new bot process → Bot connects to Telegram and starts serving. Total time: ~2 seconds.

---

## Cost Projections

### Per-VM Model (OLD — what you were going to do)

| Bots | VMs       | VM Type    | Monthly Cost |
|------|-----------|------------|-------------|
| 1    | 1         | e2-medium  | $27         |
| 10   | 10        | e2-medium  | $270        |
| 100  | 100       | e2-medium  | $2,700      |
| 500  | 500       | e2-medium  | $13,500     |

### Multi-Tenant Model (NEW)

Each idle Telegram bot uses ~30-50MB RAM. When actively handling a message
(calling Gemini API), it briefly uses ~80-120MB but the CPU work is minimal
since it's mostly waiting on the API response (I/O-bound, not CPU-bound).

| Bots     | Servers | VM Type        | RAM  | Monthly Cost | Cost/Bot |
|----------|---------|----------------|------|-------------|----------|
| 1-50     | 1       | e2-standard-2  | 8GB  | $49         | $0.98    |
| 50-150   | 1       | e2-standard-4  | 16GB | $98         | $0.65    |
| 150-350  | 1       | e2-standard-8  | 32GB | $196        | $0.56    |
| 350-700  | 2       | e2-standard-8  | 32GB | $392        | $0.56    |
| 700-1500 | 3       | e2-standard-8  | 32GB | $588        | $0.39    |

**With your $25K Google Cloud credits, you could run 150 bots for over 21 years,
or 1,500 bots for over 3.5 years, at zero out-of-pocket cost.**

### Revenue vs. Cost at $5/week per bot

| Bots | Monthly Revenue | Monthly Infra Cost | Profit  | Margin |
|------|----------------|--------------------|---------|--------|
| 10   | $200           | $49                | $151    | 75%    |
| 50   | $1,000         | $49                | $951    | 95%    |
| 100  | $2,000         | $98                | $1,902  | 95%    |
| 500  | $10,000        | $392               | $9,608  | 96%    |

---

## Phase 1: Set Up the GCP Bot Host Server

### 1.1 Create the VM

```bash
gcloud compute instances create openclaw-bot-host \
  --project=openclaw-prototype \
  --zone=us-central1-c \
  --machine-type=e2-standard-2 \
  --network-interface=network-tier=PREMIUM,stack-type=IPV4_ONLY,subnet=default \
  --tags=https-server,http-server \
  --create-disk=auto-delete=yes,boot=yes,\
image=projects/ubuntu-os-cloud/global/images/family/ubuntu-2404-lts-amd64,\
mode=rw,size=30,type=pd-balanced \
  --metadata=enable-osconfig=TRUE \
  --shielded-vtpm \
  --shielded-integrity-monitoring
```

### 1.2 Configure Firewall

```bash
# Allow your Vercel backend to reach the Bot Manager API
# IMPORTANT: In production, restrict source to Vercel's IP ranges
gcloud compute firewall-rules create allow-bot-manager-api \
  --project=openclaw-prototype \
  --allow=tcp:4000 \
  --source-ranges=0.0.0.0/0 \
  --target-tags=http-server \
  --description="Allow Bot Manager API access"
```

### 1.3 SSH In and Install Dependencies

```bash
gcloud compute ssh openclaw-bot-host --zone=us-central1-c

# Once connected:
sudo apt-get update && sudo apt-get upgrade -y

# Install Node.js 24 LTS
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo bash -
sudo apt-get install -y nodejs git

# Install PM2 globally
sudo npm install -g pm2

# Set PM2 to start on boot
pm2 startup
# (follow the command it prints)
```

---

## Phase 2: Build the Bot Manager Service

This runs ON the GCP VM. It's a lightweight Express API that Vercel calls
to start/stop/manage bot processes via PM2.

### 2.1 Project Setup on the VM

```bash
mkdir -p /home/$USER/openclaw-bot-host
cd /home/$USER/openclaw-bot-host
npm init -y
npm install express pm2 dotenv @supabase/supabase-js
npm install -D typescript @types/express @types/node tsx
```

### 2.2 File Structure

```
/home/$USER/openclaw-bot-host/
├── src/
│   ├── manager.ts           # Express API that manages bots
│   ├── bot-runner.ts         # The actual bot script (each bot runs this)
│   ├── middleware/
│   │   └── auth.ts           # API key auth for Vercel → VM calls
│   └── utils/
│       └── supabase.ts       # Supabase client
├── .env
├── package.json
└── tsconfig.json
```

### 2.3 Environment File (.env)

```env
# Bot Manager API
BOT_MANAGER_PORT=4000
BOT_MANAGER_API_KEY=your-secret-api-key-here-generate-a-long-random-one

# Supabase (service role for server-side access)
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# Gemini API (shared across all bots, or per-bot via config)
GEMINI_API_KEY=your-gemini-api-key
```

### 2.4 tsconfig.json

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "resolveJsonModule": true
  },
  "include": ["src/**/*"]
}
```

### 2.5 Bot Manager API — `src/manager.ts`

```typescript
import express from "express";
import pm2 from "pm2";
import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

dotenv.config();

const app = express();
app.use(express.json());

const PORT = process.env.BOT_MANAGER_PORT || 4000;
const API_KEY = process.env.BOT_MANAGER_API_KEY!;
const SUPABASE_URL = process.env.SUPABASE_URL!;
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// ─── Auth Middleware ─────────────────────────────────────
function requireAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const key = req.headers["x-api-key"];
  if (key !== API_KEY) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  next();
}

app.use(requireAuth);

// ─── Helper: Connect to PM2 ─────────────────────────────
function connectPM2(): Promise<void> {
  return new Promise((resolve, reject) => {
    pm2.connect((err) => {
      if (err) reject(err);
      else resolve();
    });
  });
}

function startProcess(options: pm2.StartOptions): Promise<pm2.Proc[]> {
  return new Promise((resolve, reject) => {
    pm2.start(options, (err, proc) => {
      if (err) reject(err);
      else resolve(proc as pm2.Proc[]);
    });
  });
}

function stopProcess(name: string): Promise<pm2.Proc> {
  return new Promise((resolve, reject) => {
    pm2.stop(name, (err, proc) => {
      if (err) reject(err);
      else resolve(proc as pm2.Proc);
    });
  });
}

function deleteProcess(name: string): Promise<pm2.Proc> {
  return new Promise((resolve, reject) => {
    pm2.delete(name, (err, proc) => {
      if (err) reject(err);
      else resolve(proc as pm2.Proc);
    });
  });
}

function restartProcess(name: string): Promise<pm2.Proc> {
  return new Promise((resolve, reject) => {
    pm2.restart(name, (err, proc) => {
      if (err) reject(err);
      else resolve(proc as pm2.Proc);
    });
  });
}

function listProcesses(): Promise<pm2.ProcessDescription[]> {
  return new Promise((resolve, reject) => {
    pm2.list((err, list) => {
      if (err) reject(err);
      else resolve(list);
    });
  });
}

// ─── Routes ──────────────────────────────────────────────

// POST /bots/start — Start a new bot process
app.post("/bots/start", async (req, res) => {
  const { botId, botName, telegramToken, botConfig } = req.body;

  if (!botId || !telegramToken) {
    res.status(400).json({ error: "botId and telegramToken are required" });
    return;
  }

  const processName = `bot-${botId}`;

  try {
    await connectPM2();

    // Check if already running
    const list = await listProcesses();
    const existing = list.find((p) => p.name === processName);
    if (existing && existing.pm2_env?.status === "online") {
      res.json({ success: true, message: "Bot already running", processName });
      return;
    }

    // Start the bot as a separate PM2 process
    await startProcess({
      script: path.resolve("./dist/bot-runner.js"),
      name: processName,
      env: {
        BOT_ID: botId,
        BOT_NAME: botName || "OpenClaw Bot",
        TELEGRAM_TOKEN: telegramToken,
        BOT_CONFIG: JSON.stringify(botConfig || {}),
        SUPABASE_URL: SUPABASE_URL,
        SUPABASE_KEY: SUPABASE_KEY,
        GEMINI_API_KEY: process.env.GEMINI_API_KEY || "",
      },
      max_memory_restart: "150M", // Auto-restart if a bot leaks memory
      autorestart: true,
    });

    // Save process list so bots survive server reboots
    pm2.save((err) => {
      if (err) console.error("PM2 save error:", err);
    });

    // Update bot status in Supabase
    await supabase
      .from("bots")
      .update({ status: "running", updated_at: new Date().toISOString() })
      .eq("id", botId);

    await supabase.from("bot_logs").insert({
      bot_id: botId,
      event_type: "bot_started",
      message: `Bot process ${processName} started`,
    });

    res.json({ success: true, processName });
  } catch (error: any) {
    console.error("Failed to start bot:", error);

    await supabase
      .from("bots")
      .update({ status: "error", updated_at: new Date().toISOString() })
      .eq("id", botId);

    res.status(500).json({ error: error.message });
  }
});

// POST /bots/stop — Stop a bot process
app.post("/bots/stop", async (req, res) => {
  const { botId } = req.body;
  const processName = `bot-${botId}`;

  try {
    await connectPM2();
    await stopProcess(processName);

    pm2.save(() => {});

    await supabase
      .from("bots")
      .update({ status: "stopped", updated_at: new Date().toISOString() })
      .eq("id", botId);

    await supabase.from("bot_logs").insert({
      bot_id: botId,
      event_type: "bot_stopped",
      message: `Bot process ${processName} stopped`,
    });

    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /bots/restart — Restart a bot (e.g., after config change)
app.post("/bots/restart", async (req, res) => {
  const { botId } = req.body;
  const processName = `bot-${botId}`;

  try {
    await connectPM2();
    await restartProcess(processName);
    pm2.save(() => {});

    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /bots/:botId — Permanently remove a bot process
app.delete("/bots/:botId", async (req, res) => {
  const { botId } = req.params;
  const processName = `bot-${botId}`;

  try {
    await connectPM2();
    await deleteProcess(processName);
    pm2.save(() => {});

    await supabase
      .from("bots")
      .update({ status: "deleted", updated_at: new Date().toISOString() })
      .eq("id", botId);

    await supabase.from("bot_logs").insert({
      bot_id: botId,
      event_type: "bot_deleted",
      message: `Bot process ${processName} deleted`,
    });

    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /bots/status — List all running bots with resource usage
app.get("/bots/status", async (_req, res) => {
  try {
    await connectPM2();
    const list = await listProcesses();

    const bots = list.map((proc) => ({
      name: proc.name,
      status: proc.pm2_env?.status,
      cpu: proc.monit?.cpu,
      memory: proc.monit?.memory,
      uptime: proc.pm2_env?.pm_uptime,
      restarts: proc.pm2_env?.restart_time,
    }));

    res.json({ bots, count: bots.length });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /health — Simple health check
app.get("/health", async (_req, res) => {
  try {
    await connectPM2();
    const list = await listProcesses();
    const onlineCount = list.filter(
      (p) => p.pm2_env?.status === "online"
    ).length;

    res.json({
      status: "healthy",
      totalBots: list.length,
      onlineBots: onlineCount,
      uptime: process.uptime(),
    });
  } catch (error: any) {
    res.status(500).json({ status: "unhealthy", error: error.message });
  }
});

// ─── Start Server ────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`🤖 Bot Manager API running on port ${PORT}`);
});
```

### 2.6 Bot Runner Script — `src/bot-runner.ts`

This is the script that PM2 spawns once per bot. Each instance gets its
own environment variables (Telegram token, bot config, etc.).

```typescript
// This file runs as a separate PM2 process for each bot.
// PM2 passes bot-specific env vars when starting it.

import { createClient } from "@supabase/supabase-js";

const BOT_ID = process.env.BOT_ID!;
const BOT_NAME = process.env.BOT_NAME || "OpenClaw Bot";
const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN!;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY!;
const BOT_CONFIG = JSON.parse(process.env.BOT_CONFIG || "{}");
const SUPABASE_URL = process.env.SUPABASE_URL!;
const SUPABASE_KEY = process.env.SUPABASE_KEY!;

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// ─── Telegram Bot Setup ──────────────────────────────────
// Using the Telegram Bot API directly via fetch (no heavy library needed)

const TELEGRAM_API = `https://api.telegram.org/bot${TELEGRAM_TOKEN}`;

interface TelegramUpdate {
  update_id: number;
  message?: {
    message_id: number;
    chat: { id: number; first_name?: string };
    text?: string;
    date: number;
  };
}

let offset = 0;

async function getUpdates(): Promise<TelegramUpdate[]> {
  try {
    const res = await fetch(
      `${TELEGRAM_API}/getUpdates?offset=${offset}&timeout=30`
    );
    const data = await res.json();
    return data.ok ? data.result : [];
  } catch (error) {
    console.error(`[${BOT_NAME}] Telegram polling error:`, error);
    return [];
  }
}

async function sendMessage(chatId: number, text: string): Promise<void> {
  try {
    await fetch(`${TELEGRAM_API}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: "Markdown",
      }),
    });
  } catch (error) {
    console.error(`[${BOT_NAME}] Send message error:`, error);
  }
}

// ─── Gemini API Integration ──────────────────────────────

async function callGemini(userMessage: string): Promise<string> {
  try {
    const systemPrompt =
      BOT_CONFIG.systemPrompt ||
      "You are a helpful AI assistant. Be concise and friendly.";

    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${GEMINI_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: systemPrompt }] },
          contents: [{ parts: [{ text: userMessage }] }],
          generationConfig: {
            temperature: BOT_CONFIG.temperature || 0.7,
            maxOutputTokens: BOT_CONFIG.maxTokens || 1024,
          },
        }),
      }
    );

    const data = await res.json();
    return (
      data.candidates?.[0]?.content?.parts?.[0]?.text ||
      "Sorry, I couldn't generate a response."
    );
  } catch (error) {
    console.error(`[${BOT_NAME}] Gemini API error:`, error);
    return "Sorry, I'm having trouble right now. Please try again.";
  }
}

// ─── Main Loop (Long Polling) ────────────────────────────

async function main() {
  console.log(`🤖 [${BOT_NAME}] Bot starting (ID: ${BOT_ID})...`);

  // Verify Telegram token
  try {
    const meRes = await fetch(`${TELEGRAM_API}/getMe`);
    const meData = await meRes.json();
    if (!meData.ok) {
      throw new Error(`Invalid Telegram token: ${meData.description}`);
    }
    console.log(`✅ [${BOT_NAME}] Connected as @${meData.result.username}`);
  } catch (error) {
    console.error(`❌ [${BOT_NAME}] Failed to connect to Telegram:`, error);
    process.exit(1); // PM2 will restart it
  }

  // Log startup
  await supabase.from("bot_logs").insert({
    bot_id: BOT_ID,
    event_type: "bot_online",
    message: `Bot process started and connected to Telegram`,
  });

  // Poll for messages
  while (true) {
    try {
      const updates = await getUpdates();

      for (const update of updates) {
        offset = update.update_id + 1;

        if (update.message?.text) {
          const chatId = update.message.chat.id;
          const userText = update.message.text;
          const userName = update.message.chat.first_name || "User";

          console.log(`[${BOT_NAME}] ${userName}: ${userText}`);

          // Skip /start command — send welcome message
          if (userText === "/start") {
            await sendMessage(
              chatId,
              `👋 Hello ${userName}! I'm ${BOT_NAME}, powered by OpenClaw. How can I help you?`
            );
            continue;
          }

          // Call Gemini and respond
          const response = await callGemini(userText);
          await sendMessage(chatId, response);

          // Log the interaction (optional, for analytics)
          await supabase.from("bot_logs").insert({
            bot_id: BOT_ID,
            event_type: "message_handled",
            message: `Handled message from ${userName}`,
            metadata: { chatId, userText: userText.substring(0, 100) },
          });
        }
      }
    } catch (error) {
      console.error(`[${BOT_NAME}] Polling loop error:`, error);
      // Wait before retrying to avoid hammering Telegram
      await new Promise((resolve) => setTimeout(resolve, 5000));
    }
  }
}

main().catch((error) => {
  console.error(`[${BOT_NAME}] Fatal error:`, error);
  process.exit(1);
});
```

### 2.7 Build and Run the Bot Manager

```bash
# On the GCP VM:
cd /home/$USER/openclaw-bot-host

# Build TypeScript
npx tsc

# Start the Bot Manager with PM2 (so it also auto-restarts)
pm2 start dist/manager.js --name bot-manager
pm2 save
pm2 startup
```

---

## Phase 3: Supabase Database Schema

```sql
-- Users (extends Supabase Auth)
CREATE TABLE public.profiles (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  email TEXT NOT NULL,
  display_name TEXT,
  subscription_tier TEXT DEFAULT 'free'
    CHECK (subscription_tier IN ('free', 'starter', 'pro', 'enterprise')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Bots
CREATE TABLE public.bots (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  status TEXT DEFAULT 'stopped'
    CHECK (status IN ('running', 'stopped', 'error', 'deleted')),

  -- Telegram config
  telegram_token TEXT,              -- User provides their Telegram bot token
  telegram_bot_username TEXT,       -- @username of the Telegram bot

  -- Bot personality/behavior config
  bot_config JSONB DEFAULT '{
    "systemPrompt": "You are a helpful AI assistant.",
    "temperature": 0.7,
    "maxTokens": 1024
  }',

  -- Internal
  api_key TEXT DEFAULT encode(gen_random_bytes(32), 'hex'),
  host_server TEXT DEFAULT 'openclaw-bot-host',  -- Which server this bot runs on

  -- Timestamps
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Bot activity logs
CREATE TABLE public.bot_logs (
  id BIGSERIAL PRIMARY KEY,
  bot_id UUID REFERENCES public.bots(id) ON DELETE CASCADE NOT NULL,
  event_type TEXT NOT NULL,
  message TEXT,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── Row Level Security ──────────────────────────────────
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bot_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own profile" ON public.profiles
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Users can view own bots" ON public.bots
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own bots" ON public.bots
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own bots" ON public.bots
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can view own bot logs" ON public.bot_logs
  FOR SELECT USING (
    bot_id IN (SELECT id FROM public.bots WHERE user_id = auth.uid())
  );

-- ─── Auto-create profile on signup ───────────────────────
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email)
  VALUES (NEW.id, NEW.email);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
```

---

## Phase 4: Next.js Project (Vercel)

### 4.1 Initialize

```bash
npx create-next-app@latest openclaw-dashboard --typescript --tailwind --app --src-dir
cd openclaw-dashboard
npm install @supabase/supabase-js @supabase/ssr
```

### 4.2 Environment Variables (.env.local)

```env
# Supabase
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key

# Bot Host Server
BOT_HOST_URL=http://YOUR_VM_EXTERNAL_IP:4000
BOT_HOST_API_KEY=your-secret-api-key-matching-the-vm
```

### 4.3 Supabase Clients

**`src/lib/supabase-server.ts`**

```typescript
import { createClient } from "@supabase/supabase-js";

export function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false } }
  );
}
```

**`src/lib/supabase-browser.ts`**

```typescript
import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
```

### 4.4 Bot Host API Helper

**`src/lib/bot-host.ts`**

```typescript
// Communicates with the Bot Manager API running on the GCP VM

const BOT_HOST_URL = process.env.BOT_HOST_URL!;
const BOT_HOST_API_KEY = process.env.BOT_HOST_API_KEY!;

async function callBotHost(
  path: string,
  method: string = "POST",
  body?: Record<string, any>
) {
  const res = await fetch(`${BOT_HOST_URL}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      "x-api-key": BOT_HOST_API_KEY,
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ error: "Unknown error" }));
    throw new Error(error.error || `Bot host returned ${res.status}`);
  }

  return res.json();
}

export async function startBot(params: {
  botId: string;
  botName: string;
  telegramToken: string;
  botConfig?: Record<string, any>;
}) {
  return callBotHost("/bots/start", "POST", params);
}

export async function stopBot(botId: string) {
  return callBotHost("/bots/stop", "POST", { botId });
}

export async function restartBot(botId: string) {
  return callBotHost("/bots/restart", "POST", { botId });
}

export async function deleteBot(botId: string) {
  return callBotHost(`/bots/${botId}`, "DELETE");
}

export async function getBotHostStatus() {
  return callBotHost("/bots/status", "GET");
}

export async function getHostHealth() {
  return callBotHost("/health", "GET");
}
```

### 4.5 API Route: Create Bot

**`src/app/api/bots/create/route.ts`**

```typescript
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-server";
import { startBot } from "@/lib/bot-host";

export async function POST(request: NextRequest) {
  try {
    const supabase = createAdminClient();

    // Authenticate
    const authHeader = request.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const token = authHeader.split(" ")[1];
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(token);

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Parse request
    const { name, telegramToken, systemPrompt, temperature } =
      await request.json();

    if (!name || !telegramToken) {
      return NextResponse.json(
        { error: "Bot name and Telegram token are required" },
        { status: 400 }
      );
    }

    // Check bot limit
    const { data: profile } = await supabase
      .from("profiles")
      .select("subscription_tier")
      .eq("id", user.id)
      .single();

    const limits: Record<string, number> = {
      free: 1,
      starter: 3,
      pro: 10,
      enterprise: 50,
    };

    const { count } = await supabase
      .from("bots")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id)
      .not("status", "eq", "deleted");

    const limit = limits[profile?.subscription_tier || "free"];
    if ((count || 0) >= limit) {
      return NextResponse.json(
        { error: `Bot limit reached (${limit}). Upgrade to add more.` },
        { status: 403 }
      );
    }

    // Create bot record in Supabase
    const botConfig = {
      systemPrompt: systemPrompt || "You are a helpful AI assistant.",
      temperature: temperature || 0.7,
      maxTokens: 1024,
    };

    const { data: bot, error: insertError } = await supabase
      .from("bots")
      .insert({
        user_id: user.id,
        name,
        telegram_token: telegramToken,
        bot_config: botConfig,
        status: "running", // Will be set to running after PM2 starts it
      })
      .select()
      .single();

    if (insertError) {
      return NextResponse.json(
        { error: "Failed to create bot" },
        { status: 500 }
      );
    }

    // Tell the Bot Host to start the bot process
    try {
      await startBot({
        botId: bot.id,
        botName: name,
        telegramToken,
        botConfig,
      });
    } catch (hostError: any) {
      // If the host fails, mark bot as error
      await supabase
        .from("bots")
        .update({ status: "error" })
        .eq("id", bot.id);

      return NextResponse.json(
        { error: "Bot created but failed to start: " + hostError.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      bot: { id: bot.id, name: bot.name, status: "running" },
    });
  } catch (error: any) {
    console.error("Create bot error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
```

### 4.6 API Route: Bot Actions

**`src/app/api/bots/[botId]/action/route.ts`**

```typescript
import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase-server";
import { startBot, stopBot, deleteBot, restartBot } from "@/lib/bot-host";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ botId: string }> }
) {
  const { botId } = await params;
  const supabase = createAdminClient();

  // Authenticate
  const authHeader = request.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const token = authHeader.split(" ")[1];
  const {
    data: { user },
  } = await supabase.auth.getUser(token);
  if (!user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Get bot (RLS check via user_id)
  const { data: bot } = await supabase
    .from("bots")
    .select("*")
    .eq("id", botId)
    .eq("user_id", user.id)
    .single();

  if (!bot)
    return NextResponse.json({ error: "Bot not found" }, { status: 404 });

  const { action } = await request.json();

  try {
    switch (action) {
      case "start":
        await startBot({
          botId: bot.id,
          botName: bot.name,
          telegramToken: bot.telegram_token,
          botConfig: bot.bot_config,
        });
        await supabase
          .from("bots")
          .update({ status: "running" })
          .eq("id", bot.id);
        break;

      case "stop":
        await stopBot(bot.id);
        await supabase
          .from("bots")
          .update({ status: "stopped" })
          .eq("id", bot.id);
        break;

      case "restart":
        await restartBot(bot.id);
        break;

      case "delete":
        await deleteBot(bot.id);
        await supabase
          .from("bots")
          .update({ status: "deleted" })
          .eq("id", bot.id);
        break;

      default:
        return NextResponse.json(
          { error: "Invalid action" },
          { status: 400 }
        );
    }

    return NextResponse.json({ success: true, action });
  } catch (error: any) {
    return NextResponse.json(
      { error: `Failed to ${action}: ${error.message}` },
      { status: 500 }
    );
  }
}
```

### 4.7 Signup Page

**`src/app/signup/page.tsx`**

```tsx
"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase-browser";
import { useRouter } from "next/navigation";

export default function SignUpPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [botName, setBotName] = useState("");
  const [telegramToken, setTelegramToken] = useState("");
  const [systemPrompt, setSystemPrompt] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [step, setStep] = useState(1);
  const router = useRouter();
  const supabase = createClient();

  async function handleSignUp(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      // Step 1: Create account
      const { error: authError } = await supabase.auth.signUp({
        email,
        password,
      });
      if (authError) throw authError;

      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        setError(
          "Check your email to confirm your account, then come back to create your bot."
        );
        return;
      }

      // Step 2: Create the bot
      const res = await fetch("/api/bots/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          name: botName,
          telegramToken,
          systemPrompt:
            systemPrompt ||
            "You are a helpful AI assistant. Be concise and friendly.",
        }),
      });

      const result = await res.json();
      if (!res.ok) throw new Error(result.error);

      router.push("/dashboard");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center px-4">
      <div className="max-w-lg w-full">
        <h1 className="text-3xl font-bold text-white text-center mb-2">
          Create Your OpenClaw Bot
        </h1>
        <p className="text-gray-400 text-center mb-8">
          Your AI bot will be live on Telegram in under 60 seconds.
        </p>

        <form onSubmit={handleSignUp} className="space-y-5">
          {/* Account Section */}
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-5 space-y-4">
            <h2 className="text-white font-medium text-sm uppercase tracking-wider">
              1. Your Account
            </h2>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full px-4 py-3 bg-gray-800 border border-gray-700 rounded-lg
                         text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
              placeholder="Email address"
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              className="w-full px-4 py-3 bg-gray-800 border border-gray-700 rounded-lg
                         text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
              placeholder="Password (min 8 characters)"
            />
          </div>

          {/* Bot Config Section */}
          <div className="bg-gray-900 border border-gray-800 rounded-xl p-5 space-y-4">
            <h2 className="text-white font-medium text-sm uppercase tracking-wider">
              2. Your Bot
            </h2>
            <input
              type="text"
              value={botName}
              onChange={(e) => setBotName(e.target.value)}
              required
              className="w-full px-4 py-3 bg-gray-800 border border-gray-700 rounded-lg
                         text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
              placeholder="Bot name (e.g., My Sales Assistant)"
            />
            <div>
              <input
                type="text"
                value={telegramToken}
                onChange={(e) => setTelegramToken(e.target.value)}
                required
                className="w-full px-4 py-3 bg-gray-800 border border-gray-700 rounded-lg
                           text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
                placeholder="Telegram Bot Token"
              />
              <p className="text-gray-500 text-xs mt-1">
                Get this from{" "}
                <a
                  href="https://t.me/BotFather"
                  target="_blank"
                  className="text-blue-400 hover:underline"
                >
                  @BotFather
                </a>{" "}
                on Telegram
              </p>
            </div>
            <textarea
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              rows={3}
              className="w-full px-4 py-3 bg-gray-800 border border-gray-700 rounded-lg
                         text-white placeholder-gray-500 focus:outline-none focus:border-blue-500
                         resize-none"
              placeholder="Bot personality prompt (optional). E.g., 'You are a friendly fitness coach who gives workout tips...'"
            />
          </div>

          {error && (
            <div className="bg-red-500/10 border border-red-500/50 rounded-lg p-3 text-red-400 text-sm">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-700
                       text-white font-medium rounded-lg transition-colors text-lg"
          >
            {loading ? "Creating your bot..." : "Sign Up & Launch Bot 🚀"}
          </button>
        </form>
      </div>
    </div>
  );
}
```

### 4.8 Dashboard Page

**`src/app/dashboard/page.tsx`**

```tsx
"use client";

import { useEffect, useState, useCallback } from "react";
import { createClient } from "@/lib/supabase-browser";
import { useRouter } from "next/navigation";

interface Bot {
  id: string;
  name: string;
  status: string;
  telegram_bot_username: string | null;
  bot_config: Record<string, any>;
  created_at: string;
}

export default function DashboardPage() {
  const [bots, setBots] = useState<Bot[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const supabase = createClient();
  const router = useRouter();

  const loadBots = useCallback(async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) {
      router.push("/signup");
      return;
    }

    const { data } = await supabase
      .from("bots")
      .select("*")
      .not("status", "eq", "deleted")
      .order("created_at", { ascending: false });

    if (data) setBots(data);
    setLoading(false);
  }, [supabase, router]);

  useEffect(() => {
    loadBots();
    const interval = setInterval(loadBots, 15000);
    return () => clearInterval(interval);
  }, [loadBots]);

  async function handleAction(botId: string, action: string) {
    setActionLoading(`${botId}-${action}`);
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) return;

    try {
      await fetch(`/api/bots/${botId}/action`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ action }),
      });
      await loadBots();
    } finally {
      setActionLoading(null);
    }
  }

  const statusConfig: Record<string, { color: string; label: string }> = {
    running: { color: "bg-green-500", label: "Running" },
    stopped: { color: "bg-gray-500", label: "Stopped" },
    error: { color: "bg-red-500", label: "Error" },
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-950 flex items-center justify-center">
        <div className="text-gray-400">Loading your bots...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-950 p-8">
      <div className="max-w-4xl mx-auto">
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-2xl font-bold text-white">Your Bots</h1>
            <p className="text-gray-500 text-sm mt-1">
              {bots.filter((b) => b.status === "running").length} of{" "}
              {bots.length} bots running
            </p>
          </div>
          <button
            onClick={() => router.push("/dashboard/create")}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg
                       transition-colors text-sm font-medium"
          >
            + New Bot
          </button>
        </div>

        {bots.length === 0 ? (
          <div className="text-center py-20">
            <div className="text-5xl mb-4">🤖</div>
            <p className="text-gray-400 mb-4">No bots yet</p>
            <button
              onClick={() => router.push("/dashboard/create")}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg"
            >
              Create Your First Bot
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {bots.map((bot) => {
              const status = statusConfig[bot.status] || statusConfig.error;

              return (
                <div
                  key={bot.id}
                  className="bg-gray-900 border border-gray-800 rounded-xl p-6
                             hover:border-gray-700 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-3 h-3 rounded-full ${status.color} ${
                          bot.status === "running" ? "animate-pulse" : ""
                        }`}
                      />
                      <div>
                        <h2 className="text-white font-medium">{bot.name}</h2>
                        <p className="text-gray-500 text-sm">
                          {bot.bot_config?.systemPrompt?.substring(0, 60)}...
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <span
                        className="text-xs uppercase tracking-wider px-2.5 py-1
                                   rounded-full bg-gray-800 text-gray-400"
                      >
                        {status.label}
                      </span>

                      {bot.status === "stopped" && (
                        <button
                          onClick={() => handleAction(bot.id, "start")}
                          disabled={actionLoading === `${bot.id}-start`}
                          className="px-3 py-1.5 text-sm bg-green-600/20 text-green-400
                                     rounded-lg hover:bg-green-600/30 transition-colors
                                     disabled:opacity-50"
                        >
                          {actionLoading === `${bot.id}-start`
                            ? "Starting..."
                            : "Start"}
                        </button>
                      )}

                      {bot.status === "running" && (
                        <button
                          onClick={() => handleAction(bot.id, "stop")}
                          disabled={actionLoading === `${bot.id}-stop`}
                          className="px-3 py-1.5 text-sm bg-yellow-600/20 text-yellow-400
                                     rounded-lg hover:bg-yellow-600/30 transition-colors
                                     disabled:opacity-50"
                        >
                          {actionLoading === `${bot.id}-stop`
                            ? "Stopping..."
                            : "Stop"}
                        </button>
                      )}

                      <button
                        onClick={() => {
                          if (
                            confirm(
                              "Delete this bot permanently? This cannot be undone."
                            )
                          ) {
                            handleAction(bot.id, "delete");
                          }
                        }}
                        className="px-3 py-1.5 text-sm bg-red-600/10 text-red-400
                                   rounded-lg hover:bg-red-600/20 transition-colors"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
```

---

## Phase 5: Deployment Steps

### 5.1 GCP VM (one-time setup)

```bash
# 1. Create the VM
gcloud compute instances create openclaw-bot-host \
  --project=openclaw-prototype \
  --zone=us-central1-c \
  --machine-type=e2-standard-2 \
  --network-interface=network-tier=PREMIUM,stack-type=IPV4_ONLY,subnet=default \
  --tags=https-server,http-server \
  --create-disk=auto-delete=yes,boot=yes,\
image=projects/ubuntu-os-cloud/global/images/family/ubuntu-2404-lts-amd64,\
mode=rw,size=30,type=pd-balanced

# 2. SSH in
gcloud compute ssh openclaw-bot-host --zone=us-central1-c

# 3. Install Node.js + PM2 (on the VM)
curl -fsSL https://deb.nodesource.com/setup_24.x | sudo bash -
sudo apt-get install -y nodejs git
sudo npm install -g pm2 typescript

# 4. Clone/upload your bot-host code
git clone https://github.com/YOUR_ORG/openclaw-bot-host.git
cd openclaw-bot-host
npm install

# 5. Create .env file with your secrets
nano .env

# 6. Build and start
npx tsc
pm2 start dist/manager.js --name bot-manager
pm2 save
pm2 startup
# (run the command it outputs)
```

### 5.2 Vercel (Next.js dashboard)

```bash
# Push to GitHub
cd openclaw-dashboard
git init && git add -A && git commit -m "OpenClaw dashboard"
git remote add origin https://github.com/YOUR_ORG/openclaw-dashboard.git
git push -u origin main

# In Vercel:
# 1. Import the repo
# 2. Add environment variables:
#    - NEXT_PUBLIC_SUPABASE_URL
#    - NEXT_PUBLIC_SUPABASE_ANON_KEY
#    - SUPABASE_SERVICE_ROLE_KEY
#    - BOT_HOST_URL (http://YOUR_VM_IP:4000)
#    - BOT_HOST_API_KEY
# 3. Deploy
```

---

## Phase 6: Security Hardening

### 6.1 Secure the Bot Manager API

The Bot Manager API is exposed to the internet. Lock it down:

```bash
# Option A: Restrict firewall to Vercel's IP ranges
# Vercel uses dynamic IPs, so this is tricky.

# Option B (recommended): Use a shared secret + HTTPS
# Set up Nginx as a reverse proxy with Let's Encrypt:

sudo apt-get install -y nginx certbot python3-certbot-nginx

# Point a subdomain like bothost.openclaw.com to your VM IP
# Then:
sudo certbot --nginx -d bothost.openclaw.com

# Nginx config to proxy to the Bot Manager:
# /etc/nginx/sites-available/bothost
```

```nginx
server {
    server_name bothost.openclaw.com;

    location / {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    }

    # Certbot will add SSL config here
}
```

Then update your Vercel env var: `BOT_HOST_URL=https://bothost.openclaw.com`

### 6.2 Encrypt Telegram Tokens

Telegram tokens stored in Supabase should be encrypted at rest.
Add encryption in your API route before storing:

```typescript
import { createCipheriv, createDecipheriv, randomBytes } from "crypto";

const ENCRYPTION_KEY = process.env.ENCRYPTION_KEY!; // 32-byte hex string

export function encrypt(text: string): string {
  const iv = randomBytes(16);
  const cipher = createCipheriv(
    "aes-256-cbc",
    Buffer.from(ENCRYPTION_KEY, "hex"),
    iv
  );
  let encrypted = cipher.update(text, "utf8", "hex");
  encrypted += cipher.final("hex");
  return iv.toString("hex") + ":" + encrypted;
}

export function decrypt(text: string): string {
  const [ivHex, encryptedHex] = text.split(":");
  const decipher = createDecipheriv(
    "aes-256-cbc",
    Buffer.from(ENCRYPTION_KEY, "hex"),
    Buffer.from(ivHex, "hex")
  );
  let decrypted = decipher.update(encryptedHex, "hex", "utf8");
  decrypted += decipher.final("utf8");
  return decrypted;
}
```

---

## Phase 7: Monitoring and Scaling

### 7.1 PM2 Monitoring

```bash
# On the VM, check all bots:
pm2 list
pm2 monit          # Live CPU/RAM per bot
pm2 logs           # Tail all bot logs
pm2 logs bot-abc123  # Tail specific bot

# Resource summary:
pm2 status
```

### 7.2 Health Check Cron (on Vercel)

Create `src/app/api/cron/health/route.ts` and configure a Vercel cron:

```typescript
import { NextResponse } from "next/server";
import { getHostHealth } from "@/lib/bot-host";

export async function GET() {
  try {
    const health = await getHostHealth();
    console.log("Bot host health:", health);

    // If unhealthy, you could trigger alerts via email/Slack
    if (health.status !== "healthy") {
      // Send alert
    }

    return NextResponse.json(health);
  } catch (error: any) {
    console.error("Health check failed:", error);
    return NextResponse.json(
      { status: "unreachable", error: error.message },
      { status: 500 }
    );
  }
}
```

**`vercel.json`:**
```json
{
  "crons": [
    {
      "path": "/api/cron/health",
      "schedule": "*/5 * * * *"
    }
  ]
}
```

### 7.3 When to Scale

Monitor these signals to know when to add a second server:

| Signal                    | Threshold     | Action                          |
|---------------------------|---------------|---------------------------------|
| RAM usage on host         | > 80%         | Upgrade VM or add second server |
| PM2 restarts increasing   | > 5/hour      | Check for memory leaks          |
| Bot count                 | > 100 on 8GB  | Upgrade to e2-standard-4 (16GB) |
| Bot count                 | > 250 on 16GB | Add second server               |
| Gemini API latency        | > 5s avg      | Not your server — API issue     |

---

## File Structure Summary

```
PROJECT 1: openclaw-bot-host/ (runs on GCP VM)
├── src/
│   ├── manager.ts          # Express API — controls PM2
│   └── bot-runner.ts       # Individual bot script (spawned by PM2)
├── dist/                   # Compiled JS
├── .env
├── package.json
└── tsconfig.json

PROJECT 2: openclaw-dashboard/ (deploys to Vercel)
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
│   │   └── page.tsx
│   └── lib/
│       ├── bot-host.ts            # HTTP client to GCP Bot Manager
│       ├── supabase-server.ts
│       └── supabase-browser.ts
├── vercel.json
├── .env.local
├── package.json
└── tsconfig.json
```

---

## Quick Reference: The Full Flow

```
1. User visits openclaw.com/signup
2. Fills in: email, password, bot name, Telegram token, personality prompt
3. Clicks "Sign Up & Launch Bot"
4. Frontend calls Supabase Auth → creates account
5. Frontend calls POST /api/bots/create with bot details
6. Vercel API route:
   a. Inserts bot row into Supabase
   b. Calls POST http://bothost.openclaw.com/bots/start
7. Bot Manager on GCP VM:
   a. Receives the request
   b. Calls pm2.start("bot-runner.js", { env: { TELEGRAM_TOKEN, ... } })
   c. PM2 spawns a new Node.js process for that bot
   d. Bot connects to Telegram via long polling
   e. Returns success
8. User sees their bot on the dashboard with status "Running"
9. Someone messages the Telegram bot
10. bot-runner.ts receives the message → calls Gemini API → sends response
11. Total infrastructure: ONE server running all bots
```
