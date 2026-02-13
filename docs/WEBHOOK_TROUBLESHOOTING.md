# Webhook Troubleshooting — Messages, Tokens, Activity Not Updating

If your dashboard shows 0 messages, no token usage, and no activity when you message your bot, the **webhook from the bot host to the dashboard** is likely failing.

## Error: "Webhook Config Missing" / "BOT_API_KEY not set"

If your Bot Logs show **Webhook Config Missing** with message "DASHBOARD_WEBHOOK_URL/BOT_API_KEY not set", the bot process does not have the required env vars for webhook reporting.

**BOT_API_KEY** is the bot's `api_key` from the `bots` table. It is passed by the dashboard when you **Start** a bot. It is **not** the same as `DASHBOARD_WEBHOOK_API_KEY` in your manager `.env`.

**Fix:**
1. In the dashboard, **Stop** your bot.
2. **Start** your bot again from the dashboard.
3. The dashboard sends `botApiKey: bot.api_key` to the manager, which passes it as `BOT_API_KEY` to the bot process.
4. If the bot was "already running" when you clicked Start, the manager returns early and does not restart — so you must Stop first, then Start.

## Error: `401 Unauthorized — {"error":"Missing webhook headers"}`

This means the bot is calling the dashboard webhook, but the request is missing required auth headers. Common causes:

### 1. Proxy/CDN Stripping Headers

Some proxies (Cloudflare, nginx, Vercel Edge) strip custom `x-*` headers. The dashboard now accepts an **Authorization header fallback** that most proxies pass through.

**Fix:** Redeploy the bot host with the latest `bot-runner.ts` (sends both `x-webhook-*` and `Authorization` headers). Restart the bot:

```bash
pm2 restart bot-<your-bot-id>
```

### 2. Manager Environment Not Set

On your **GCP VM** (openclaw-bot-host), ensure `.env` has:

```env
DASHBOARD_WEBHOOK_URL=https://app.ketonu.com
```

(Use your actual dashboard URL, e.g. `https://app.ketonu.com`)

### 3. Bot api_key Not Passed

When the dashboard starts a bot, it sends the bot's `api_key` to the manager. The manager passes it as `BOT_API_KEY` to the bot process.

- **Check:** The `bots` table must have `api_key` populated (auto-generated on create).
- **Check:** The dashboard's `startBot` must pass `botApiKey: bot.api_key` when calling the manager.

### 4. Restart Required After Config Change

If you added `DASHBOARD_WEBHOOK_URL` or fixed `api_key`, you must **restart the bot** so it picks up the new env:

```bash
# On the GCP VM
pm2 restart bot-<your-bot-id>
```

Or restart from the dashboard (Stop → Start).

## Quick Checklist

| Item | Where | What to check |
|------|-------|---------------|
| DASHBOARD_WEBHOOK_URL | GCP VM `.env` | Set to your dashboard URL (e.g. `https://app.ketonu.com`) |
| api_key | Dashboard DB `bots` table | Non-null for your bot |
| Bot restart | PM2 | Restart after any env/config change |
| Webhook URL | Bot calls | `{DASHBOARD_WEBHOOK_URL}/api/webhook/message` |

## Data Flow

1. User sends message on Telegram → Bot receives it (polling or webhook).
2. Bot processes with Gemini → Gets `inputTokens`, `outputTokens`, `responseTimeMs`.
3. Bot logs `message_handled` to `bot_logs` (Supabase) — **Activity**.
4. Bot calls dashboard `POST /api/webhook/message` with message + token data.
5. Dashboard verifies HMAC signature (using `bots.api_key`), then:
   - Inserts into `chat_messages`
   - Upserts `bot_usage_daily`
   - Increments `bots.total_messages`, `total_input_tokens`, `total_output_tokens`
   - Upserts `bot_sessions`

If step 4 fails (401), steps 5 never run — so messages, tokens, and sessions stay at 0.

## Verify Webhook Works

After fixing and restarting, send a test message to your bot. Check:

1. **Dashboard** — Messages count and tokens should increment.
2. **PM2 logs** — No more `[webhook] 401` errors:
   ```bash
   pm2 logs bot-<your-bot-id> 2>&1 | grep webhook
   ```
