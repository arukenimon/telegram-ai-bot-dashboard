# Bot Host: Fix Cut-Off Responses & Add Conversation Memory

Copy and paste the following prompt to an AI assistant working in the **openclaw-bot-host** repository:

---

## Prompt

```
I need to fix two issues with our Telegram AI bot that uses the Gemini API:

## Issue 1: Responses get cut off mid-sentence

The bot's replies are truncated before completing. For example, a user asks "give a long story about the future" and the bot response ends abruptly like: "Not in the" — the rest is missing.

**Cause:** `maxOutputTokens` is too low (default 1024). Long responses get truncated by the Gemini API.

**Fix:**
- Use `maxOutputTokens` from BOT_CONFIG.maxTokens (the dashboard now sends this; default 8192)
- Ensure generationConfig includes: `maxOutputTokens: BOT_CONFIG.maxTokens || 8192`
- Gemini 2.5 models support up to 65,536 output tokens

**Telegram limit:** Telegram has a 4096 character limit per message. If the response exceeds that, split it into multiple messages (e.g., chunk by 4000 chars and send each chunk).

## Issue 2: AI has no conversation memory

The bot does not remember previous messages in the chat. Each message is treated in isolation.

**Cause:** The Gemini API is called with only the current user message. For multi-turn conversations, the API requires the full conversation history in the `contents` array.

**Fix:** Implement multi-turn conversation per the Gemini REST API:

From the docs, the request body should look like:

```json
{
  "system_instruction": { "parts": [{ "text": "Your system prompt..." }] },
  "contents": [
    { "role": "user", "parts": [{ "text": "Hello" }] },
    { "role": "model", "parts": [{ "text": "Great to meet you. What would you like to know?" }] },
    { "role": "user", "parts": [{ "text": "I have two dogs..." }] }
  ],
  "generationConfig": {
    "temperature": 0.7,
    "maxOutputTokens": 8192
  }
}
```

**Implementation:**

1. **In-memory conversation store per chat:**
   - Use a Map: `chatHistory: Map<chatId, Array<{role: "user"|"model", text: string}>>`
   - When a new user message arrives: append it to history for that chatId
   - Build the `contents` array from history (alternating user/model)
   - Call Gemini with full contents
   - Append the model's response to history
   - Trim history to avoid token limits: keep last N turns (e.g., 20 messages = 10 user + 10 model) or a token budget.

2. **History limits:**
   - Keep last 20 messages (10 exchanges) or ~8000 tokens total to stay within context limits
   - Older messages can be dropped from the front

3. **Reset on /start:**
   - When user sends /start, clear the history for that chatId (optional, for fresh conversation)

**Example flow:**

```javascript
// Pseudocode
const chatHistory = new Map(); // chatId -> [{role, text}, ...]

function getHistoryForChat(chatId) {
  return chatHistory.get(chatId) || [];
}

function buildContents(history, newUserMessage) {
  const contents = history.map(({ role, text }) => ({
    role: role === "user" ? "user" : "model",
    parts: [{ text }],
  }));
  contents.push({ role: "user", parts: [{ text: newUserMessage }] });
  return contents;
}

function trimHistory(history, maxMessages = 20) {
  if (history.length <= maxMessages) return history;
  return history.slice(-maxMessages);
}

// When message received:
const history = getHistoryForChat(chatId);
const contents = buildContents(history, userText);
const response = await callGemini(contents); // pass full contents, not just userText

// Append to history
const updated = [...history, { role: "user", text: userText }, { role: "model", text: response }];
chatHistory.set(chatId, trimHistory(updated));

// Send response (split if > 4096 chars for Telegram)
await sendMessage(chatId, response);
```

**Important:** Refactor `callGemini` to accept `contents` (the full array) instead of a single user message string. The system_instruction stays the same; only the contents change.

## Summary of changes

1. `maxOutputTokens`: Use BOT_CONFIG.maxTokens from config (default 8192)
2. `contents`: Send full conversation history (array of {role, parts}) instead of single message
3. In-memory Map to store chat history per telegram chatId
4. Trim history to avoid token overflow
5. Split responses > 4096 chars for Telegram before sending

Please analyze the bot-runner codebase first, then implement these changes. Follow the existing structure (e.g., if using Supabase, how to integrate; if the webhook flow needs the full response for token counting, ensure that still works).
```

---

## After Applying

1. Restart existing bots (or they'll pick up new config on next restart)
2. Update maxTokens in the dashboard for existing bots (Edit → Max Response Tokens → 8192)
3. Test: send a multi-turn message like "I have 2 dogs" then "How many paws?" — the bot should remember
4. Test: ask for a long story — the response should not be cut off
