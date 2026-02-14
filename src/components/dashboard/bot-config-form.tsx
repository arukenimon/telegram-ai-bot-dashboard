"use client";

import { useState } from "react";
import type { AllowedUserId, Bot } from "@/types";
import {
  getTextModelsForProvider,
  getModelByProviderModel,
  DEFAULT_MODEL,
  IMAGE_MODEL,
} from "@/lib/ai-models";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase-browser";
import { X } from "lucide-react";

interface BotConfigFormProps {
  bot: Bot;
  onClose: () => void;
}

const PERSONALITY_TEMPLATES = {
  professional:
    "You are a professional AI assistant. Be formal, thorough, and citation-heavy. Structure responses clearly with headings and bullet points. Prioritize accuracy over brevity.",
  creative:
    "You are a creative companion. Be playful, use metaphors and analogies, think laterally. Encourage exploration and curiosity. Adapt your tone to match the user's energy.",
  technical:
    "You are a technical expert. Focus on code, step-by-step explanations, and trade-offs. Use code blocks liberally. Explain the 'why' behind recommendations.",
  custom: "",
};

export function normalizeAllowedUserIds(value: unknown): AllowedUserId[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((entry) => {
      if (entry === null || entry === undefined) return null;

      if (typeof entry === "string" || typeof entry === "number") {
        const id = String(entry).trim();
        return id ? { provider: "telegram", id } : null;
      }

      if (typeof entry === "object") {
        const candidate = entry as {
          id?: unknown;
          provider?: unknown;
          label?: unknown;
        };
        const id =
          typeof candidate.id === "string" || typeof candidate.id === "number"
            ? String(candidate.id).trim()
            : "";

        if (!id) return null;

        const provider =
          candidate.provider === "telegram" ||
            candidate.provider === "whatsapp" ||
            candidate.provider === "discord"
            ? candidate.provider
            : "telegram";

        const label =
          typeof candidate.label === "string" && candidate.label.trim()
            ? candidate.label.trim()
            : undefined;

        return { provider, id, label };
      }

      return null;
    })
    .filter((entry): entry is AllowedUserId => Boolean(entry));
}

/**
 * Form for editing bot configuration (name and personality prompt).
 * Token is immutable after creation for security.
 */
export function BotConfigForm({ bot, onClose }: BotConfigFormProps) {
  const supabase = createClient();
  const [botName, setBotName] = useState(bot.name);
  const [personality, setPersonality] = useState(bot.bot_config?.systemPrompt || "");
  const [personalityTemplate, setPersonalityTemplate] = useState<"professional" | "creative" | "technical" | "custom">("custom");
  const [temperature, setTemperature] = useState(
    typeof bot.bot_config?.temperature === "number"
      ? String(bot.bot_config.temperature)
      : "0.7"
  );
  const [accessMode, setAccessMode] = useState<"public" | "private">(
    bot.bot_config?.accessMode === "public" ? "public" : "private"
  );
  const [model, setModel] = useState(() => {
    const raw = bot.ai_model ?? bot.bot_config?.model ?? DEFAULT_MODEL;
    // Never use image model for text — it's auto-used for image requests only
    if (raw === IMAGE_MODEL) return DEFAULT_MODEL;
    const def = getModelByProviderModel(raw);
    return def ? raw : DEFAULT_MODEL;
  });
  const [maxTokens, setMaxTokens] = useState(
    String(
      typeof bot.bot_config?.maxTokens === "number" && bot.bot_config.maxTokens >= 256
        ? bot.bot_config.maxTokens
        : 8192
    )
  );

  const [allowedUserIds, setAllowedUserIds] = useState<AllowedUserId[]>(() =>
    normalizeAllowedUserIds(bot.bot_config?.allowedUserIds)
  );

  const [newProvider, setNewProvider] = useState<AllowedUserId["provider"]>("telegram");
  const [newLabel, setNewLabel] = useState("");
  const [newUserId, setNewUserId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function addUserId() {
    const userId = newUserId.trim();
    const label = newLabel.trim();

    if (!userId) {
      setError("User ID is required");
      return;
    }

    if (!/^\d+$/.test(userId)) {
      setError("User ID must be a number");
      return;
    }

    if (allowedUserIds.some((u: AllowedUserId) => u.id === userId && u.provider === newProvider)) {
      setError("This user ID already exists for this provider");
      return;
    }

    const newUser = {
      provider: newProvider,
      label: label || undefined,
      id: userId,
    };

    setAllowedUserIds([...allowedUserIds, newUser]);
    setNewUserId("");
    setNewLabel("");
    setError("");
  }

  function removeUserId(provider: string, userId: string) {
    setAllowedUserIds(
      allowedUserIds.filter(
        (u: AllowedUserId) => !(u.id === userId && u.provider === provider)
      )
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const normalizedAccessMode = accessMode === "public" ? "public" : "private";
      const parsedTemp = parseFloat(temperature);
      const numericTemp = Number.isFinite(parsedTemp) ? parsedTemp : 0.7;
      const safeTemperature = Math.min(Math.max(numericTemp, 0), 2);
      const parsedMaxTokens = parseInt(maxTokens, 10);
      const safeMaxTokens = Number.isFinite(parsedMaxTokens)
        ? Math.min(Math.max(parsedMaxTokens, 256), 65536)
        : 8192;
      const normalizedAllowedUserIds = allowedUserIds;

      const safeModel = model === IMAGE_MODEL ? DEFAULT_MODEL : model;
      const botConfigUpdate = {
        ...(bot.bot_config ?? {}),
        systemPrompt: personality.trim(),
        temperature: safeTemperature,
        maxTokens: safeMaxTokens,
        accessMode: normalizedAccessMode,
        allowedUserIds: normalizedAllowedUserIds,
        model: safeModel,
        memoryEnabled: (bot.bot_config as { memoryEnabled?: boolean })?.memoryEnabled ?? true,
        webSearchEnabled: (bot.bot_config as { webSearchEnabled?: boolean })?.webSearchEnabled ?? true,
        skillsEnabled: (bot.bot_config as { skillsEnabled?: boolean })?.skillsEnabled ?? true,
        memoryFlushInterval: (bot.bot_config as { memoryFlushInterval?: number })?.memoryFlushInterval ?? 15,
      };

      const { error: updateError } = await supabase
        .from("bots")
        .update({
          name: botName.trim(),
          ai_model: safeModel,
          bot_config: botConfigUpdate,
          updated_at: new Date().toISOString(),
        })
        .eq("id", bot.id);

      if (updateError) throw updateError;

      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session) {
        await fetch(`/api/bots/${bot.id}/soul`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            personality: personality.trim(),
            response_rules: "",
            boundaries: "",
            custom_instructions: "",
          }),
        });
      }

      // If bot is running, restart it to pick up new config
      if (bot.status === "running") {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (session) {
          await fetch(`/api/bots/${bot.id}/action`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${session.access_token}`,
            },
            body: JSON.stringify({ action: "restart" }),
          });
        }
      }

      onClose();
      // Trigger page refresh to show updated data
      window.location.reload();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Failed to update bot";
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  async function statusBot() {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (session) {
      await fetch(`/api/bots/${bot.id}/action`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ action: "status" }),
      });
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-5">
      <Input
        label="Bot Name"
        value={botName}
        onChange={(e) => setBotName(e.target.value)}
        required
      />

      <div className="space-y-1.5">
        <label className="block text-sm font-medium text-gray-300">
          Personality Template
        </label>
        <select
          value={personalityTemplate}
          onChange={(e) => {
            const v = e.target.value as "professional" | "creative" | "technical" | "custom";
            setPersonalityTemplate(v);
            if (v !== "custom") {
              const t = PERSONALITY_TEMPLATES[v as keyof typeof PERSONALITY_TEMPLATES];
              setPersonality(t);
            }
          }}
          className="w-full rounded-lg border border-[#2a2a2a] bg-[#1a1a1a] px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50 focus:border-teal-500/50"
        >
          <option value="professional">Professional Assistant</option>
          <option value="creative">Creative Companion</option>
          <option value="technical">Technical Expert</option>
          <option value="custom">Custom</option>
        </select>
      </div>

      <Textarea
        label="Personality Prompt"
        value={personality}
        onChange={(e) => {
          setPersonality(e.target.value);
          setPersonalityTemplate("custom");
        }}
        rows={4}
        hint={`${personality.length}/2000 characters`}
      />

      <Input
        label="Temperature"
        type="number"
        min={0}
        max={2}
        step={0.1}
        value={temperature}
        onChange={(e) => setTemperature(e.target.value)}
        hint="Controls creativity. 0 = precise, 2 = more creative."
      />

      <Input
        label="Max Response Tokens"
        type="number"
        min={256}
        max={65536}
        step={256}
        value={maxTokens}
        onChange={(e) => setMaxTokens(e.target.value)}
        hint="Higher = longer responses (default 8192). Prevents cut-off replies."
      />

      <div className="space-y-1.5">
        <label className="block text-sm font-medium text-gray-300">
          AI Model
        </label>
        <select
          value={model}
          onChange={(e) => setModel(e.target.value)}
          className="w-full rounded-lg border border-[#2a2a2a] bg-[#1a1a1a] px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50 focus:border-teal-500/50"
        >
          {getTextModelsForProvider("google").map((m) => (
            <option key={m.providerModel} value={m.providerModel}>
              {m.name} — {m.description}
            </option>
          ))}
        </select>
        <p className="text-xs text-gray-500">
          Higher-tier models produce better responses.
        </p>
      </div>

      <div className="space-y-1.5">
        <label className="block text-sm font-medium text-gray-300">
          Access Mode
        </label>
        <select
          value={accessMode}
          onChange={(e) =>
            setAccessMode(e.target.value === "public" ? "public" : "private")
          }
          className="w-full rounded-lg border border-[#2a2a2a] bg-[#1a1a1a] px-4 py-3 text-white focus:outline-none focus:ring-2 focus:ring-teal-500/50 focus:border-teal-500/50"
        >
          <option value="private">Private (recommended)</option>
          <option value="public">Public</option>
        </select>
        <p className="text-xs text-gray-500">
          Private bots only respond to users listed below.
        </p>
      </div>

      {/* Access Control Section */}
      <div>
        <label className="block text-sm font-medium text-white mb-2">
          Access Control (Optional)
        </label>
        <p className="text-xs text-gray-500 mb-3">
          Add user IDs to restrict who can use this bot. Applies only when Access Mode is Private.
        </p>

        <div className="grid grid-cols-12 gap-2 mb-3">
          {/* Provider Select */}
          <div className="col-span-3">
            <select
              value={newProvider}
              onChange={(e) =>
                setNewProvider(e.target.value as AllowedUserId["provider"])
              }
              className="w-full h-10 rounded-lg border border-[#2a2a2a] bg-[#1e1e1e] px-3 text-sm text-white focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              <option value="telegram">Telegram</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="discord">Discord</option>
            </select>
          </div>

          {/* Label Input */}
          <div className="col-span-3">
            <input
              type="text"
              placeholder="Label (optional)"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              className="w-full h-10 rounded-lg border border-[#2a2a2a] bg-[#1e1e1e] px-3 text-sm text-white placeholder-gray-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          {/* User ID Input */}
          <div className="col-span-4">
            <input
              type="text"
              placeholder="User ID (e.g., 123456789)"
              value={newUserId}
              onChange={(e) => setNewUserId(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addUserId();
                }
              }}
              className="w-full h-10 rounded-lg border border-[#2a2a2a] bg-[#1e1e1e] px-3 text-sm text-white placeholder-gray-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>


          {/* Add Button */}
          <div className="col-span-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={addUserId}
              className="w-full h-10"
            >
              Add
            </Button>
          </div>
        </div>

        {allowedUserIds.length > 0 && (
          <div>
            <p className="text-xs text-gray-600 mb-2">
              Allowed users ({allowedUserIds.length}):
            </p>
            <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
              {allowedUserIds.map((user: AllowedUserId, index: number) => (
                <div
                  key={`${user.provider}-${user.id}-${index}`}
                  className="flex items-center justify-between bg-[#252525] rounded-lg px-3 py-2 text-sm"
                >
                  <div className="flex items-center gap-3 flex-1">
                    <span className="inline-flex items-center rounded-md bg-blue-500/10 px-2 py-1 text-xs font-medium text-blue-400 capitalize">
                      {user.provider}
                    </span>
                    {user.label && (
                      <span className="text-gray-400 text-xs">{user.label}</span>
                    )}
                    <span className="text-gray-300 font-mono">{user.id}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeUserId(user.provider, user.id)}
                    className="text-gray-500 hover:text-red-400 transition-colors"
                    title="Remove user"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <p className="text-xs text-gray-600 mt-2">
          💡 Tip: For Telegram, message{" "}
          <a
            href="https://t.me/userinfobot"
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-400 hover:underline"
          >
            @userinfobot
          </a>{" "}
          to get your user ID
        </p>
      </div>

      <p className="text-xs text-gray-600">
        Telegram token cannot be changed after creation for security reasons.
      </p>

      {error && (
        <p className="text-sm text-red-400">{error}</p>
      )}

      <div className="flex justify-end gap-3 pt-2">
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" size="sm" loading={loading}>
          Save Changes
        </Button>
      </div>
    </form>
  );
}

