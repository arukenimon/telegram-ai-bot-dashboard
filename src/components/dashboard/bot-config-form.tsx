"use client";

import { useState } from "react";
import type { Bot } from "@/types";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase-browser";

interface BotConfigFormProps {
  bot: Bot;
  onClose: () => void;
}

/**
 * Form for editing bot configuration (name and personality prompt).
 * Token is immutable after creation for security.
 */
export function BotConfigForm({ bot, onClose }: BotConfigFormProps) {
  const [botName, setBotName] = useState(bot.name);
  const [personality, setPersonality] = useState(bot.bot_config?.systemPrompt || "");
  const [temperature, setTemperature] = useState(
    typeof bot.bot_config?.temperature === "number"
      ? String(bot.bot_config.temperature)
      : "0.7"
  );
  const [accessMode, setAccessMode] = useState<"public" | "private">(
    bot.bot_config?.accessMode === "public" ? "public" : "private"
  );
  const [allowedUserIds, setAllowedUserIds] = useState(
    (bot.bot_config?.allowedUserIds || []).join(", ")
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const supabase = createClient();

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const normalizedAccessMode = accessMode === "public" ? "public" : "private";
      const parsedAllowedUserIds = allowedUserIds
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean);
      const parsedTemp = parseFloat(temperature);
      const numericTemp = Number.isFinite(parsedTemp) ? parsedTemp : 0.7;
      const safeTemperature = Math.min(Math.max(numericTemp, 0), 2);

      const { error: updateError } = await supabase
        .from("bots")
        .update({
          name: botName.trim(),
          bot_config: {
            ...(bot.bot_config ?? {}),
            systemPrompt: personality.trim(),
            temperature: safeTemperature,
            maxTokens: 1024,
            accessMode: normalizedAccessMode,
            allowedUserIds: parsedAllowedUserIds,
          },
          updated_at: new Date().toISOString(),
        })
        .eq("id", bot.id);

      if (updateError) throw updateError;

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

  return (
    <form onSubmit={handleSave} className="space-y-4">
      <Input
        label="Bot Name"
        value={botName}
        onChange={(e) => setBotName(e.target.value)}
        required
      />

      <Textarea
        label="Personality Prompt"
        value={personality}
        onChange={(e) => setPersonality(e.target.value)}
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
          Private bots only respond to allowed Telegram users.
        </p>
      </div>

      {accessMode === "private" && (
        <Input
          label="Allowed Telegram User IDs"
          placeholder="e.g., 123456789, 987654321"
          value={allowedUserIds}
          onChange={(e) => setAllowedUserIds(e.target.value)}
          hint="Comma-separated. Get your ID via @userinfobot."
        />
      )}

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
