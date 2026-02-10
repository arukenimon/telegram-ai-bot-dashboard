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
import { Mail, Lock, Bot, Key, MessageSquare, AlertCircle, CheckCircle2 } from "lucide-react";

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
  onVideoToggle?: (visible: boolean) => void;
}

/**
 * Multi-step signup form:
 * Step 1: Create account (email/password or Google OAuth)
 * Step 2: Configure bot (name, token, personality)
 *
 * Google OAuth users skip step 1 and go directly to step 2 after OAuth callback.
 */
export function SignupForm({ onVideoToggle }: SignupFormProps) {
  const router = useRouter();
  const supabase = createClient();

  // Form state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [botName, setBotName] = useState("");
  const [telegramToken, setTelegramToken] = useState("");
  const [personality, setPersonality] = useState("");

  // UI state
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  function validateStep1(): boolean {
    const errors: Record<string, string> = {};
    if (!email.trim()) errors.email = "Email is required";
    else if (!email.includes("@")) errors.email = "Please enter a valid email";
    if (password.length < 8)
      errors.password = "Password must be at least 8 characters";
    if (password !== confirmPassword)
      errors.confirmPassword = "Passwords do not match";
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  function validateStep2(): boolean {
    const errors: Record<string, string> = {};
    if (!botName.trim()) errors.botName = "Bot name is required";
    if (botName.length > 50) errors.botName = "Bot name too long (max 50 chars)";
    if (!telegramToken.trim())
      errors.telegramToken = "Telegram token is required";
    else if (!isValidTelegramToken(telegramToken.trim()))
      errors.telegramToken = "Invalid token format. Expected: 123456789:ABCdefGHI...";
    if (personality.length > 2000)
      errors.personality = "Personality too long (max 2000 characters)";
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function handleStep1Submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!validateStep1()) return;

    setLoading(true);

    try {
      const { error: authError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
      });

      if (authError) throw authError;

      // Check if session was created (email confirmation may be required)
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        setSuccessMessage(
          "Check your email to confirm your account, then sign in to create your bot."
        );
        setLoading(false);
        return;
      }

      // Account created with auto-confirm — proceed to step 2
      setStep(2);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Something went wrong";
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  async function handleStep2Submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!validateStep2()) return;

    setLoading(true);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        setError("Session expired. Please sign in again.");
        setLoading(false);
        return;
      }

      // Create the bot via API route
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
      router.refresh();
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
          queryParams: {
            access_type: "offline",
            prompt: "consent",
          },
        },
      });

      if (authError) throw authError;
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "Something went wrong";
      setError(message);
      setGoogleLoading(false);
    }
  }

  // Success message (email confirmation required)
  if (successMessage) {
    return (
      <Card className="text-center">
        <div className="space-y-4 py-4">
          <CheckCircle2 className="mx-auto h-12 w-12 text-teal-400" />
          <div>
            <h3 className="text-lg font-semibold text-white">Check Your Email</h3>
            <p className="mt-2 text-sm text-gray-400">{successMessage}</p>
          </div>
          <Button
            variant="secondary"
            onClick={() => router.push("/signin")}
            className="mt-4"
          >
            Go to Sign In
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {/* Step indicator */}
      <div className="flex items-center justify-center gap-3">
        <div className="flex items-center gap-2">
          <div
            className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
              step >= 1
                ? "bg-teal-500 text-white"
                : "border border-[#2a2a2a] text-gray-500"
            }`}
          >
            {step > 1 ? <CheckCircle2 className="h-4 w-4" /> : "1"}
          </div>
          <span className={`text-sm ${step >= 1 ? "text-white" : "text-gray-500"}`}>
            Account
          </span>
        </div>
        <div className="h-px w-8 bg-[#2a2a2a]" />
        <div className="flex items-center gap-2">
          <div
            className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
              step >= 2
                ? "bg-teal-500 text-white"
                : "border border-[#2a2a2a] text-gray-500"
            }`}
          >
            2
          </div>
          <span className={`text-sm ${step >= 2 ? "text-white" : "text-gray-500"}`}>
            Bot Setup
          </span>
        </div>
      </div>

      {step === 1 && (
        <>
          {/* Google OAuth Button */}
          <button
            type="button"
            onClick={handleGoogleSignUp}
            disabled={googleLoading || loading}
            className="flex w-full items-center justify-center gap-3 rounded-xl border border-[#2a2a2a] bg-[#1e1e1e] px-4 py-3.5 text-sm font-medium text-white transition-all hover:bg-[#252525] hover:border-[#333] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <GoogleIcon />
            {googleLoading ? "Redirecting to Google..." : "Sign up with Google"}
          </button>

          {/* Divider */}
          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-[#2a2a2a]" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-[#0a0a0a] px-3 text-gray-500">or sign up with email</span>
            </div>
          </div>

          <form onSubmit={handleStep1Submit} className="space-y-4">
            <Card>
              <div className="space-y-4">
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
                  <Input
                    type="email"
                    placeholder="Email address"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: "" }));
                    }}
                    error={fieldErrors.email}
                    required
                    autoComplete="email"
                    className="pl-10"
                  />
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
                  <Input
                    type="password"
                    placeholder="Password (min 8 characters)"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: "" }));
                    }}
                    error={fieldErrors.password}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    className="pl-10"
                  />
                </div>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
                  <Input
                    type="password"
                    placeholder="Confirm password"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (fieldErrors.confirmPassword) setFieldErrors((p) => ({ ...p, confirmPassword: "" }));
                    }}
                    error={fieldErrors.confirmPassword}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    className="pl-10"
                  />
                </div>
              </div>
            </Card>

            {error && (
              <div className="flex items-start gap-2 rounded-xl border border-red-500/20 bg-red-500/5 p-3 text-sm text-red-400">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <Button
              type="submit"
              size="lg"
              loading={loading}
              className="w-full text-base"
            >
              {loading ? "Creating account..." : "Continue"}
            </Button>
          </form>
        </>
      )}

      {step === 2 && (
        <form onSubmit={handleStep2Submit} className="space-y-4">
          <Card>
            <h2 className="mb-4 text-xs font-medium uppercase tracking-wider text-gray-500">
              Configure Your Bot
            </h2>
            <div className="space-y-4">
              <div className="relative">
                <Bot className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
                <Input
                  placeholder="Bot name (e.g., My Sales Assistant)"
                  value={botName}
                  onChange={(e) => {
                    setBotName(e.target.value);
                    if (fieldErrors.botName) setFieldErrors((p) => ({ ...p, botName: "" }));
                  }}
                  error={fieldErrors.botName}
                  required
                  className="pl-10"
                />
              </div>

              <TokenInstructions onToggle={onVideoToggle} />

              <div className="relative">
                <Key className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
                <Input
                  placeholder="Telegram Bot Token"
                  value={telegramToken}
                  onChange={(e) => {
                    setTelegramToken(e.target.value);
                    if (fieldErrors.telegramToken) setFieldErrors((p) => ({ ...p, telegramToken: "" }));
                  }}
                  error={fieldErrors.telegramToken}
                  hint="Get this from @BotFather on Telegram"
                  required
                  className="pl-10"
                />
              </div>

              <div className="relative">
                <MessageSquare className="absolute left-3 top-3 h-4 w-4 text-gray-500" />
                <Textarea
                  placeholder="Bot personality prompt (optional). E.g., 'You are a friendly fitness coach who gives workout tips...'"
                  value={personality}
                  onChange={(e) => setPersonality(e.target.value)}
                  error={fieldErrors.personality}
                  rows={3}
                  hint={`${personality.length}/2000 characters`}
                  className="pl-10"
                />
              </div>
            </div>
          </Card>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-500/20 bg-red-500/5 p-3 text-sm text-red-400">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex gap-3">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={() => setStep(1)}
              className="text-base"
            >
              Back
            </Button>
            <Button
              type="submit"
              size="lg"
              loading={loading}
              className="flex-1 text-base"
            >
              {loading ? "Creating your bot..." : "Launch Bot"}
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
