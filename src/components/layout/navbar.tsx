"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase-browser";
import { cn } from "@/utils";
import { Button } from "@/components/ui/button";
import type { User } from "@supabase/supabase-js";

/**
 * Sticky top navbar with logo, navigation links, and auth state.
 * Shows different nav items depending on authentication status.
 */
export function Navbar() {
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const supabase = createClient();

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => setUser(user));

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, [supabase.auth]);

  async function handleSignOut() {
    await supabase.auth.signOut();
    window.location.href = "/";
  }

  return (
    <nav className="sticky top-0 z-40 border-b border-[#2a2a2a] bg-[#0a0a0a]/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-2 font-bold text-lg">
          <span className="text-2xl">🐾</span>
          <span className="text-white">
            Open<span className="text-teal-400">Claw</span>
          </span>
        </Link>

        {/* Desktop Nav */}
        <div className="hidden items-center gap-6 sm:flex">
          {user ? (
            <>
              <Link
                href="/dashboard"
                className={cn(
                  "text-sm transition-colors",
                  pathname === "/dashboard"
                    ? "text-white"
                    : "text-gray-400 hover:text-white"
                )}
              >
                Dashboard
              </Link>
              <div className="flex items-center gap-3">
                <span className="text-sm text-gray-500">{user.email}</span>
                <Button variant="ghost" size="sm" onClick={handleSignOut}>
                  Sign Out
                </Button>
              </div>
            </>
          ) : (
            <>
              <Link
                href="/signin"
                className="text-sm text-gray-400 hover:text-white transition-colors"
              >
                Sign In
              </Link>
              <Link
                href="/signup"
                className="text-sm text-gray-400 hover:text-white transition-colors"
              >
                Sign Up
              </Link>
              <Link href="/signup">
                <Button size="sm">Get Started</Button>
              </Link>
            </>
          )}
        </div>

        {/* Mobile Menu Toggle */}
        <button
          className="sm:hidden text-gray-400 hover:text-white cursor-pointer"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="Toggle navigation menu"
        >
          <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            {menuOpen ? (
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            ) : (
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
            )}
          </svg>
        </button>
      </div>

      {/* Mobile Menu */}
      {menuOpen && (
        <div className="border-t border-[#2a2a2a] px-4 pb-4 pt-2 sm:hidden">
          {user ? (
            <div className="space-y-3">
              <Link
                href="/dashboard"
                className="block text-sm text-gray-300 hover:text-white"
                onClick={() => setMenuOpen(false)}
              >
                Dashboard
              </Link>
              <p className="text-sm text-gray-500">{user.email}</p>
              <Button variant="ghost" size="sm" onClick={handleSignOut}>
                Sign Out
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <Link
                href="/signin"
                className="block text-sm text-gray-300 hover:text-white"
                onClick={() => setMenuOpen(false)}
              >
                Sign In
              </Link>
              <Link
                href="/signup"
                className="block text-sm text-gray-300 hover:text-white"
                onClick={() => setMenuOpen(false)}
              >
                Sign Up
              </Link>
            </div>
          )}
        </div>
      )}
    </nav>
  );
}
