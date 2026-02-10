import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase-server";

/**
 * OAuth callback route.
 * After the user signs in/up with Google, Supabase redirects here with an auth code.
 * We exchange the code for a session, then redirect based on user state:
 * - Existing user (has bots) → /dashboard
 * - New user (no bots) → /dashboard/create (to set up first bot)
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next");

  if (code) {
    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error) {
      // If a specific redirect was requested, honor it
      if (next) {
        return NextResponse.redirect(`${origin}${next}`);
      }

      // Check if the user already has bots (existing user vs new sign-up)
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { data: bots } = await supabase
          .from("bots")
          .select("id")
          .eq("user_id", user.id)
          .not("status", "eq", "deleted")
          .limit(1);

        // New user with no bots → guide them to create first bot
        if (!bots || bots.length === 0) {
          return NextResponse.redirect(`${origin}/dashboard/create`);
        }
      }

      // Existing user with bots → straight to dashboard
      return NextResponse.redirect(`${origin}/dashboard`);
    }
  }

  // If something went wrong, redirect to sign-in with an error hint
  return NextResponse.redirect(`${origin}/signin?error=auth_callback_failed`);
}
