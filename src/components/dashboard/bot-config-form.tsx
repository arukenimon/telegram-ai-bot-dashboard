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
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const supabase = createClient();

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      const { error: updateError } = await supabase
        .from("bots")
        .update({
          name: botName.trim(),
          bot_config: {
            ...bot.bot_config,
            systemPrompt: personality.trim(),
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
