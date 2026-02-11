"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";
import { isValidTelegramToken } from "@/utils";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TokenInstructions } from "@/components/auth/token-instructions";
import { DemoVideo } from "@/components/auth/demo-video";

/**
 * Create a new bot from the dashboard.
 * Separate from signup — user is already authenticated.
 * Desktop: form left, portrait demo video right. Mobile: stacked.
 */
export default function CreateBotPage() {
  const router = useRouter();
  const supabase = createClient();

  const [botName, setBotName] = useState("");
  const [telegramToken, setTelegramToken] = useState("");
  const [personality, setPersonality] = useState("");
  const [temperature, setTemperature] = useState("0.7");
  const [accessMode, setAccessMode] = useState<"public" | "private">("private");
  const [allowedUserIds, setAllowedUserIds] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [showVideo, setShowVideo] = useState(false);

  const handleVideoToggle = useCallback((visible: boolean) => {
    setShowVideo(visible);
  }, []);

  function validate(): boolean {
    const errors: Record<string, string> = {};

    if (!botName.trim()) errors.botName = "Bot name is required";
    if (botName.length > 50) errors.botName = "Bot name too long (max 50 chars)";
    if (!telegramToken.trim())
      errors.telegramToken = "Telegram token is required";
    else if (!isValidTelegramToken(telegramToken.trim()))
      errors.telegramToken = "Invalid token format";
    if (personality.length > 2000)
      errors.personality = "Personality too long (max 2000 characters)";
    const parsedTemp = parseFloat(temperature);
    if (Number.isNaN(parsedTemp)) {
      errors.temperature = "Temperature must be a number";
    } else if (parsedTemp < 0 || parsedTemp > 2) {
      errors.temperature = "Temperature must be between 0 and 2";
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!validate()) return;

    setLoading(true);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        router.push("/signin");
        return;
      }

      const res = await fetch("/api/bots/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          name: botName.trim(),
          telegramToken: telegramToken.trim(),
          personality:
            personality.trim() ||
            "You are a helpful AI assistant. Be concise and friendly.",
          temperature: parseFloat(temperature),
          accessMode,
          allowedUserIds: allowedUserIds
            .split(",")
            .map((id) => id.trim())
            .filter(Boolean),
        }),
      });

      const result = await res.json();

      if (!res.ok) {
        throw new Error(result.error || "Failed to create bot");
      }

      router.push("/dashboard");
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Something went wrong";
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="px-4 py-12">
      <div className="mx-auto max-w-6xl">
        <div className="flex flex-col items-start gap-8 lg:flex-row lg:justify-center">
          {/* Left column — form */}
          <div className="w-full max-w-lg">
            <div className="mb-8">
              <button
                onClick={() => router.back()}
                className="mb-4 text-sm text-gray-500 hover:text-white transition-colors cursor-pointer"
              >
                &larr; Back to Dashboard
              </button>
              <h1 className="text-2xl font-bold text-white">Create a New Bot</h1>
              <p className="mt-1 text-gray-400">
                Configure your bot and launch it on Telegram.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <Card>
                <div className="space-y-4">
                  <Input
                    label="Bot Name"
                    placeholder="e.g., My Sales Assistant"
                    value={botName}
                    onChange={(e) => setBotName(e.target.value)}
                    error={fieldErrors.botName}
                    required
                  />

                  <TokenInstructions onToggle={handleVideoToggle} />

                  <Input
                    label="Telegram Bot Token"
                    placeholder="Paste your token from @BotFather"
                    value={telegramToken}
                    onChange={(e) => setTelegramToken(e.target.value)}
                    error={fieldErrors.telegramToken}
                    required
                  />

                  <Textarea
                    label="Personality Prompt"
                    placeholder="Describe your bot's personality and behavior..."
                    value={personality}
                    onChange={(e) => setPersonality(e.target.value)}
                    error={fieldErrors.personality}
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
                    error={fieldErrors.temperature}
                    hint="Controls creativity. 0 = precise, 2 = more creative."
                  />

                  <div className="space-y-1.5">
                    <label className="block text-sm font-medium text-gray-300">
                      Access Mode
                    </label>
                    <select
                      value={accessMode}
                      onChange={(e) =>
                        setAccessMode(
                          e.target.value === "public" ? "public" : "private"
                        )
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
                </div>
              </Card>

              {error && (
                <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
                  {error}
                </div>
              )}

              <Button
                type="submit"
                size="lg"
                loading={loading}
                className="w-full"
              >
                {loading ? "Launching..." : "Launch Bot"}
              </Button>
            </form>
          </div>

          {/* Right column — portrait demo video */}
          {showVideo && (
            <div className="w-full lg:sticky lg:top-24 lg:w-auto lg:max-w-[300px]">
              <DemoVideo visible={showVideo} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
