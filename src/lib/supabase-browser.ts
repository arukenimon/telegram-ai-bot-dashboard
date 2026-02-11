import { createBrowserClient } from "@supabase/ssr";

/**
 * Creates a Supabase client for browser-side usage.
 * Uses the publishable key — all queries are subject to Row Level Security.
 *
 * During build/SSG, env vars may not be set. We use placeholder values
 * so the build succeeds — these clients are never actually used during
 * static generation (they're only active in "use client" components
 * running in the browser).
 */

// This is for client-side usage in "use client" components. It reads from env vars directly.
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co",
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "placeholder-key"
  );
}
