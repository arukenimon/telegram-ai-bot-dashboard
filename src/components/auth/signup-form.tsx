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

/**
 * Google "G" logo SVG used in the OAuth button.
 */
function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

interface SignupFormProps {
  /** Called when user toggles the token instructions open/closed */
  onVideoToggle?: (visible: boolean) => void;
}

/**
 * Signup form combining account creation and bot configuration
 * into a single streamlined flow. Also supports Google OAuth sign-up.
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
  const [googleLoading, setGoogleLoading] = useState(false);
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

  async function handleGoogleSignUp() {
    setError("");
    setGoogleLoading(true);

    try {
      const { error: authError } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
        },
      });

      if (authError) throw authError;
      // The browser will redirect to Google — no need to do anything else here
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Something went wrong";
      setError(message);
      setGoogleLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Google OAuth Button */}
      <button
        type="button"
        onClick={handleGoogleSignUp}
        disabled={googleLoading || loading}
        className="flex w-full items-center justify-center gap-3 rounded-lg border border-gray-700 bg-white/5 px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
      >
        <GoogleIcon />
        {googleLoading ? "Redirecting to Google..." : "Sign up with Google"}
      </button>

      {/* Divider */}
      <div className="relative">
        <div className="absolute inset-0 flex items-center">
          <div className="w-full border-t border-gray-700" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-gray-950 px-2 text-gray-500">or sign up with email</span>
        </div>
      </div>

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
        {loading ? "Creating your bot..." : "Sign Up & Launch Bot"}
      </Button>
    </form>
    </div>
  );
}
