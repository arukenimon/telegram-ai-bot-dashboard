# Model Switching Implementation Plan

## Executive Summary

This document outlines a step-by-step plan to add AI model switching to the OpenClaw Telegram bot platform. The implementation enables users to select from different Gemini models during bot creation and in bot settings, with support for accurate token tracking and future extensibility to non-Gemini providers.

---

## 1. Current Architecture Overview

### 1.1 System Components

```
┌─────────────────────────────────────────────────────────────────────────┐
│  openclaw-dashboard (this repo)                                         │
│  - Next.js app on Vercel                                                 │
│  - Bot creation UI, config form, analytics                               │
│  - Calls Bot Manager API to start/stop bots                              │
│  - Receives webhooks for message/token tracking                          │
└────────────────────────────────┬────────────────────────────────────────┘
                                 │ HTTP
                                 ▼
┌─────────────────────────────────────────────────────────────────────────┐
│  openclaw-bot-host (separate repo, GCP VM)                               │
│  - Express API + PM2 process manager                                     │
│  - Each bot: bot-runner.ts → Telegram long polling + Gemini API           │
│  - Hardcoded: gemini-2.0-flash model                                     │
│  - Webhooks to dashboard for token usage                                 │
└─────────────────────────────────────────────────────────────────────────┘
```

### 1.2 Current Data Flow

| Component | Model Usage | Token Tracking |
|-----------|-------------|----------------|
| **bots.bot_config** | Not present | N/A |
| **Bot Host** | Hardcoded `gemini-2.0-flash` | Tokens from Gemini response → webhook |
| **Webhook** | N/A | `inputTokens`, `outputTokens` → Supabase |
| **chat_messages** | No model column | `input_tokens`, `output_tokens` |
| **bot_usage_daily** | No model column | `total_input_tokens`, `total_output_tokens` |

### 1.3 OpenClaw Model Format (Reference)

From [OpenClaw docs](https://docs.openclaw.ai/providers):

- **Format:** `provider/model` (e.g., `google/gemini-2.5-flash`)
- **Gemini provider:** `google`
- **Auth:** `GEMINI_API_KEY`

---

## 2. Gemini Models (from [Google AI docs](https://ai.google.dev/gemini-api/docs/models))

### 2.1 Recommended Text Models for Chat Bots

| Model ID | Tier | Input Limit | Output Limit | Best For |
|----------|------|-------------|--------------|----------|
| `gemini-2.5-pro` | Pro | 1,048,576 | 65,536 | Best reasoning, complex tasks |
| `gemini-2.5-flash` | Flash | 1,048,576 | 65,536 | Balance of speed & quality |
| `gemini-2.5-flash-lite` | Flash-Lite | 1,048,576 | 65,536 | Cost-efficient, high throughput |
| `gemini-2.0-flash` | Legacy | 1,048,576 | 8,192 | Deprecated Mar 31, 2026 |

### 2.2 Token Limits for Model-Specific Validation

Different models have different `maxOutputTokens` limits (e.g., gemini-2.0-flash: 8,192 vs gemini-2.5-flash: 65,536). The bot config `maxTokens` should be validated against the selected model's output limit.

---

## 3. Implementation Plan

### Phase 1: Dashboard — Model Registry & Types

**1.1 Create model registry module**

Create `src/lib/ai-models.ts` with:

- **Provider interface:** `{ id, name, models: ModelDef[] }`
- **Model interface:** `{ id, name, providerId, inputLimit, outputLimit, tier }`
- **Gemini models:** Static list of supported models (gemini-2.5-pro, gemini-2.5-flash, gemini-2.5-flash-lite)
- **Default model:** `google/gemini-2.5-flash`
- **Helper:** `getModelById(providerModel: string) => ModelDef | null`
- **Helper:** `getModelsForProvider(providerId: string) => ModelDef[]`

Design for extensibility: add `anthropic`, `openai` later by extending the registry.

**1.2 Extend BotConfig type**

In `src/types/index.ts`:

```ts
export interface BotConfig {
  systemPrompt: string;
  temperature: number;
  maxTokens: number;
  accessMode?: "public" | "private";
  allowedUserIds?: AllowedUserId[];
  /** OpenClaw-style: provider/model (e.g. google/gemini-2.5-flash) */
  model?: string;
}
```

**1.3 Default model in bot config**

When `model` is absent, default to `google/gemini-2.5-flash` in both dashboard and bot host.

---

### Phase 2: Dashboard — UI for Model Selection

**2.1 Create Bot page (`/dashboard/create`)**

- Add **AI Model** dropdown after Temperature
- Options: from `getModelsForProvider('google')`
- Display: model name + tier badge (e.g., "Gemini 2.5 Flash — Balanced")
- Default: `google/gemini-2.5-flash`
- Include `model` in the JSON body sent to `/api/bots/create`

**2.2 Bot Config Form (`BotConfigForm`)**

- Add **AI Model** dropdown (same options)
- Persist `model` in `bot_config` when saving
- If bot is running, restart to pick up new model

**2.3 Bot detail page**

- Show current model in the bot config section (read-only or link to edit)

---

### Phase 3: API Layer — Pass Model to Bot Host

**3.1 Create bot API**

In `/api/bots/create/route.ts`:

- Accept `model` from request body (optional)
- Validate against registry: `getModelById(model)` must exist
- Include `model` in `botConfig` when calling `startBot()`

**3.2 Update bot config API**

In `/api/bots/[botId]/config` (if exists) or via Supabase update:

- Allow updating `model` in `bot_config`
- Validate model against registry

**3.3 Bot Host start params**

`BotHostStartParams.botConfig` already accepts `Record<string, unknown>`. Ensure `model` is passed through.

---

### Phase 4: Bot Host (openclaw-bot-host) Changes

> **Note:** The bot host is a separate repository. These changes must be applied there.

**4.1 Read model from BOT_CONFIG**

In `bot-runner.ts`:

```ts
const modelId = BOT_CONFIG.model || "google/gemini-2.5-flash";
// Parse provider/model; for Gemini, use the model part in the API URL
const geminiModel = modelId.startsWith("google/") ? modelId.split("/")[1] : "gemini-2.5-flash";
```

**4.2 Use model in Gemini API URL**

Replace hardcoded URL:

```ts
// Before
`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=...`

// After
`https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent?key=...`
```

**4.3 Extract token usage from Gemini response**

Gemini API returns `usageMetadata` in the response:

```json
{
  "usageMetadata": {
    "promptTokenCount": 10,
    "candidatesTokenCount": 20,
    "totalTokenCount": 30
  }
}
```

- `promptTokenCount` = input tokens
- `candidatesTokenCount` = output tokens

Use these when calling the dashboard webhook.

**4.4 Webhook payload**

Include `model` in webhook payload for per-model analytics (optional but recommended):

```json
{
  "botId": "...",
  "model": "google/gemini-2.5-flash",
  "inputTokens": 10,
  "outputTokens": 20,
  ...
}
```

---

### Phase 5: Token Tracking & Per-Model Analytics

**5.1 Webhook: accept model in payload**

In `/api/webhook/message/route.ts`:

- Accept `model` in `WebhookMessagePayload`
- Store in `chat_messages.metadata` or add `model_id` column (see 5.2)

**5.2 Database: optional model column**

For per-model usage reporting, add:

```sql
ALTER TABLE public.chat_messages
  ADD COLUMN IF NOT EXISTS model_id TEXT;
```

And optionally:

```sql
ALTER TABLE public.bot_usage_daily
  ADD COLUMN IF NOT EXISTS model_id TEXT;
```

For daily aggregation by model, you could either:
- Add `model_id` to `bot_usage_daily` and have one row per (bot, date, model), or
- Store model breakdown in a JSONB column.

**Recommendation:** Start with `chat_messages.metadata->>'model'` to avoid schema changes. Add dedicated columns when you need efficient per-model reporting.

**5.3 Token limits per model**

The registry’s `outputLimit` can drive:

- Validating `maxTokens` in bot config against the selected model
- Showing a hint in the UI (e.g., "This model supports up to 65,536 output tokens")

---

### Phase 6: Future-Proofing for Additional Providers

**6.1 Provider abstraction**

```
src/lib/ai-models/
  index.ts
  providers/
    google.ts    # Gemini models
    anthropic.ts # (future) Claude models
    openai.ts    # (future) GPT models
```

**6.2 Adding a new provider**

1. Add provider to registry with `id`, `name`, `models`
2. Add API key / auth handling in bot host (per-provider)
3. In bot host, dispatch to the correct API client based on `provider` in `model` string

**6.3 Bot host: provider router**

```ts
const [provider, model] = (BOT_CONFIG.model || "google/gemini-2.5-flash").split("/");
if (provider === "google") {
  return callGemini(model, ...);
}
if (provider === "anthropic") {
  return callClaude(model, ...);
}
```

---

## 4. File Change Summary

### In openclaw-dashboard (this repo)

| File | Changes |
|------|---------|
| `src/lib/ai-models.ts` | **New** — Model registry, Gemini models, helpers |
| `src/types/index.ts` | Add `model?: string` to `BotConfig` |
| `src/app/dashboard/create/page.tsx` | Add model dropdown, include `model` in create payload |
| `src/components/dashboard/bot-config-form.tsx` | Add model dropdown, persist `model` |
| `src/app/api/bots/create/route.ts` | Validate and pass `model` in `botConfig` |
| `src/app/api/webhook/message/route.ts` | Fix double `request.json()` bug; accept `model` in payload; store in metadata |
| `src/types/index.ts` | Add `model?: string` to `WebhookMessagePayload` |

### In openclaw-bot-host (separate repo)

| File | Changes |
|------|---------|
| `src/bot-runner.ts` | Read `model` from BOT_CONFIG, use in Gemini URL, extract token usage, send `model` in webhook |

---

## 5. Webhook Bug Fix

The webhook currently calls `request.json()` twice (lines 33 and 46). Fix by:

```ts
const body = (await request.json()) as WebhookMessagePayload;
// Use body for the rest; remove the second await request.json()
```

---

## 6. Implementation Order

1. **Phase 1** — Model registry + types ✅ (dashboard)
2. **Phase 2** — Create page + Bot Config Form UI ✅ (dashboard)
3. **Phase 3** — API validation and passing `model` ✅ (dashboard)
4. **Phase 4** — Bot host changes (in that repo) — **TODO**
5. **Phase 5** — Webhook model handling ✅ (dashboard: accepts `model`, stores in metadata)
6. **Phase 6** — Apply when adding new providers

---

## 7. Testing Checklist

- [ ] Create bot with default model → bot runs with gemini-2.5-flash
- [ ] Create bot with gemini-2.5-pro → bot runs with gemini-2.5-pro
- [ ] Edit bot config, change model → restart applies new model
- [ ] Webhook receives correct input/output tokens
- [ ] Dashboard usage stats reflect tokens correctly
- [ ] Invalid model ID is rejected with clear error

---

## 8. References

- [Gemini API Models](https://ai.google.dev/gemini-api/docs/models)
- [OpenClaw Model Providers](https://docs.openclaw.ai/providers)
- [OpenClaw Model Concepts](https://docs.openclaw.ai/concepts/models)
- [OpenClaw Model Provider Config](https://docs.openclaw.ai/concepts/model-providers) — `provider/model` format, `google/gemini-3-pro-preview` example
