# Bot Host Phase 4 Implementation Prompt

Copy and paste the following prompt to an AI assistant working in the **openclaw-bot-host** repository:

---

## Prompt

```
I need to implement Phase 4 of a model switching feature for our Telegram AI bot. The dashboard (openclaw-dashboard) has already been updated to send a `model` field in the bot config. I need you to modify the bot host so it uses the selected model and reports token usage correctly.

**IMPORTANT: Analyze the codebase first.** Before making any changes:
1. Search for where the Gemini API is called (likely in bot-runner.ts or similar)
2. Locate where the bot config (BOT_CONFIG) is read from environment variables
3. Find where the dashboard webhook is called (to report message/token usage)
4. Understand how PM2 or the manager passes config to each bot process

**Context:**
- The dashboard sends `botConfig` when starting a bot, which now includes `model` in OpenClaw format: `provider/model` (e.g., `google/gemini-2.5-flash`)
- For Gemini, the provider is `google` and the model ID is the part after the slash (e.g., `gemini-2.5-flash`)
- Default model when absent: `google/gemini-2.5-flash`
- The dashboard webhook at POST /api/webhook/message expects: `botId`, `telegramChatId`, `direction`, `inputTokens`, `outputTokens`, and optionally `model`

**Required changes:**

1. **Read model from BOT_CONFIG**
   - Where BOT_CONFIG is parsed (e.g., from process.env.BOT_CONFIG), ensure you read the `model` field
   - Default to `google/gemini-2.5-flash` if model is missing
   - Parse `provider/model` to extract the Gemini model ID for the API URL (e.g., `google/gemini-2.5-flash` → use `gemini-2.5-flash` in the API)

2. **Use dynamic model in Gemini API URL**
   - Replace the hardcoded model (e.g., `gemini-2.0-flash`) in the Gemini API URL with the model from config
   - The Gemini API URL format is: `https://generativelanguage.googleapis.com/v1beta/models/{MODEL_ID}:generateContent?key={API_KEY}`

3. **Extract token usage from Gemini API response**
   - The Gemini API returns `usageMetadata` in the response:
     - `promptTokenCount` = input tokens
     - `candidatesTokenCount` = output tokens
   - Use these values when reporting to the webhook

4. **Include model in webhook payload**
   - When calling the dashboard webhook to report a message, add `model` to the payload (the full provider/model string, e.g., `google/gemini-2.5-flash`)
   - This enables per-model analytics and billing in the future

**Example code snippets (adapt to your codebase):**

```javascript
// Parsing model from config
const modelRef = BOT_CONFIG?.model || "google/gemini-2.5-flash";
const geminiModelId = modelRef.startsWith("google/") 
  ? modelRef.split("/")[1] 
  : "gemini-2.5-flash";

// Gemini API URL
const url = `https://generativelanguage.googleapis.com/v1beta/models/${geminiModelId}:generateContent?key=${GEMINI_API_KEY}`;

// After Gemini response
const inputTokens = data.usageMetadata?.promptTokenCount ?? 0;
const outputTokens = data.usageMetadata?.candidatesTokenCount ?? 0;

// Webhook payload
await fetch(DASHBOARD_WEBHOOK_URL, {
  method: "POST",
  headers: { "Content-Type": "application/json", "x-api-key": WEBHOOK_API_KEY },
  body: JSON.stringify({
    botId: BOT_ID,
    telegramChatId: chatId,
    direction: "outbound",
    inputTokens,
    outputTokens,
    model: modelRef,
    messageText: responseText,
    // ... other fields
  }),
});
```

**Validation:**
- Ensure existing bots without `model` in config still work (fallback to default)
- Ensure token counts are correctly extracted and sent to the webhook
- Ensure the webhook receives the `model` field when the bot host sends it

Please analyze the codebase first, then implement these changes. If the structure differs from what I described, adapt the implementation accordingly while keeping the same behavior.
```

---

## Usage

1. Open the **openclaw-bot-host** repository in your AI assistant (Cursor, etc.)
2. Copy the entire content inside the code block above (from "I need to implement" through "same behavior")
3. Paste it as a new prompt/request
4. The AI will analyze the codebase and apply the changes
