"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";
import { isValidTelegramToken } from "@/utils";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TokenInstructions } from "./token-instructions";

interface SignupFormProps {
  /** Called when user toggles the token instructions open/closed */
  onVideoToggle?: (visible: boolean) => void;
}

/**
 * Signup form combining account creation and bot configuration
 * into a single streamlined flow.
 */
export function SignupForm({ onVideoToggle }: SignupFormProps) {
  const router = useRouter();
  const supabase = createClient();

  // Form state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [botName, setBotName] = useState("");
  const [telegramToken, setTelegramToken] = useState("");
  const [personality, setPersonality] = useState("");

  // UI state
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function validate(): boolean {
    const errors: Record<string, string> = {};

    if (!email.includes("@")) errors.email = "Please enter a valid email";
    if (password.length < 8)
      errors.password = "Password must be at least 8 characters";
    if (!botName.trim()) errors.botName = "Bot name is required";
    if (botName.length > 50) errors.botName = "Bot name too long (max 50 chars)";
    if (!telegramToken.trim())
      errors.telegramToken = "Telegram token is required";
    else if (!isValidTelegramToken(telegramToken.trim()))
      errors.telegramToken =
        "Invalid token format. Expected: 123456789:ABCdefGHI...";
    if (personality.length > 2000)
      errors.personality = "Personality too long (max 2000 characters)";

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!validate()) return;

    setLoading(true);

    try {
      // Step 1: Create account via Supabase Auth
      const { error: authError } = await supabase.auth.signUp({
        email,
        password,
      });

      if (authError) throw authError;

      // Check if session was created (email confirmation may be required)
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        setError(
          "Check your email to confirm your account, then sign in to create your bot."
        );
        setLoading(false);
        return;
      }

      // Step 2: Create the bot via our API route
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
        }),
      });

      const result = await res.json();

      if (!res.ok) {
        throw new Error(result.error || "Failed to create bot");
      }

      // Success — navigate to dashboard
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
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Account Section */}
      <Card>
        <h2 className="mb-4 text-xs font-medium uppercase tracking-wider text-gray-500">
          1. Your Account
        </h2>
        <div className="space-y-4">
          <Input
            type="email"
            placeholder="Email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={fieldErrors.email}
            required
            autoComplete="email"
          />
          <Input
            type="password"
            placeholder="Password (min 8 characters)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.password}
            required
            minLength={8}
            autoComplete="new-password"
          />
        </div>
      </Card>

      {/* Bot Config Section */}
      <Card>
        <h2 className="mb-4 text-xs font-medium uppercase tracking-wider text-gray-500">
          2. Your Bot
        </h2>
        <div className="space-y-4">
          <Input
            placeholder="Bot name (e.g., My Sales Assistant)"
            value={botName}
            onChange={(e) => setBotName(e.target.value)}
            error={fieldErrors.botName}
            required
          />

          <TokenInstructions onToggle={onVideoToggle} />

          <Input
            placeholder="Telegram Bot Token"
            value={telegramToken}
            onChange={(e) => setTelegramToken(e.target.value)}
            error={fieldErrors.telegramToken}
            hint="Get this from @BotFather on Telegram"
            required
          />

          <Textarea
            placeholder="Bot personality prompt (optional). E.g., 'You are a friendly fitness coach who gives workout tips...'"
            value={personality}
            onChange={(e) => setPersonality(e.target.value)}
            error={fieldErrors.personality}
            rows={3}
            hint={`${personality.length}/2000 characters`}
          />
        </div>
      </Card>

      {/* Error Display */}
      {error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400">
          {error}
        </div>
      )}

      {/* Submit Button */}
      <Button
        type="submit"
        size="lg"
        loading={loading}
        className="w-full text-base"
      >
        {loading ? "Creating your bot..." : "Sign Up & Launch Bot 🚀"}
      </Button>
    </form>
  );
}
