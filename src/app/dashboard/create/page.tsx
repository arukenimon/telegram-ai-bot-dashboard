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
import { AllowedUserId } from "@/types";
import { getTextModelsForProvider, DEFAULT_MODEL } from "@/lib/ai-models";
import { X } from "lucide-react";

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
  const [model, setModel] = useState(DEFAULT_MODEL);
  const [maxTokens, setMaxTokens] = useState("8192");
  const [allowedUserIds, setAllowedUserIds] = useState<AllowedUserId[]>([]);

  const [newProvider, setNewProvider] = useState<AllowedUserId["provider"]>("telegram");
  const [newLabel, setNewLabel] = useState("");
  const [newUserId, setNewUserId] = useState("");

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
    } else     if (parsedTemp < 0 || parsedTemp > 2) {
      errors.temperature = "Temperature must be between 0 and 2";
    }
    const parsedMaxTokens = parseInt(maxTokens, 10);
    if (Number.isNaN(parsedMaxTokens) || parsedMaxTokens < 256 || parsedMaxTokens > 65536) {
      errors.maxTokens = "Max tokens must be between 256 and 65536";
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
          model,
          maxTokens: parseInt(maxTokens, 10),
          allowedUserIds: allowedUserIds
            .map((u) => ({ provider: u.provider, id: u.id, label: u.label }))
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

  function removeUserId(provider: string, userId: string) {
    setAllowedUserIds(
      allowedUserIds.filter(
        (u: AllowedUserId) => !(u.id === userId && u.provider === provider)
      )
    );
  }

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

                  <Input
                    label="Max Response Tokens"
                    type="number"
                    min={256}
                    max={65536}
                    step={256}
                    value={maxTokens}
                    onChange={(e) => setMaxTokens(e.target.value)}
                    error={fieldErrors.maxTokens}
                    hint="Higher = longer responses. Default 8192. Telegram has a 4096 character limit per message."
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
                        setAccessMode(
                          e.target.value == "public" ? "public" : "private"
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
                    <div>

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
