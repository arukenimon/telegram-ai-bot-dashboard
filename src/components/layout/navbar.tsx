"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase-browser";
import { cn } from "@/utils";
import { Button } from "@/components/ui/button";
import { PawPrint, Menu, X } from "lucide-react";
import type { User } from "@supabase/supabase-js";

/**
 * Sticky top navbar with logo, navigation links, and auth state.
 * Shows different nav items depending on authentication status.
 * Mobile: compact height, hamburger menu with full-width links.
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
    <nav className="fixed top-0 left-0 right-0 z-50 h-14 sm:h-16 border-b border-[#2a2a2a] bg-[#0a0a0a]/95 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-6xl items-center justify-between px-4 sm:px-6">
        {/* Logo */}
        <Link href="/" className="flex items-center gap-1.5 font-bold text-base sm:gap-2 sm:text-lg">
          <PawPrint className="h-4 w-4 text-teal-400 sm:h-5 sm:w-5" />
          <span className="text-white">
            Open<span className="text-teal-400">Claw</span>
          </span>
        </Link>

        {/* Desktop Nav */}
        <div className="hidden items-center gap-4 sm:flex sm:gap-6">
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
                <span className="max-w-[180px] truncate text-sm text-gray-500">
                  {user.email}
                </span>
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
          className="sm:hidden text-gray-400 hover:text-white cursor-pointer transition-colors duration-200"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="Toggle navigation menu"
        >
          {menuOpen ? (
            <X className="h-5 w-5" />
          ) : (
            <Menu className="h-5 w-5" />
          )}
        </button>
      </div>

      {/* Mobile Menu */}
      {menuOpen && (
        <div className="border-t border-[#2a2a2a] px-4 pb-4 pt-3 sm:hidden ">
          {user ? (
            <div className="space-y-3">
              <Link
                href="/dashboard"
                className="block text-sm text-gray-300 hover:text-white"
                onClick={() => setMenuOpen(false)}
              >
                Dashboard
              </Link>
              <p className="truncate text-sm text-gray-500">{user.email}</p>
              <Button variant="ghost" size="sm" onClick={handleSignOut} className="w-full justify-start">
                Sign Out
              </Button>
            </div>
          ) : (
            <div className="space-y-1">
              <Link
                href="/signin"
                className="block rounded-lg px-3 py-2.5 text-sm text-gray-300 hover:bg-[#1e1e1e] hover:text-white transition-colors"
                onClick={() => setMenuOpen(false)}
              >
                Sign In
              </Link>
              <Link
                href="/signup"
                className="block rounded-lg px-3 py-2.5 text-sm text-gray-300 hover:bg-[#1e1e1e] hover:text-white transition-colors"
                onClick={() => setMenuOpen(false)}
              >
                Sign Up
              </Link>
              <div className="pt-2">
                <Link href="/signup" onClick={() => setMenuOpen(false)}>
                  <Button size="sm" className="w-full">Get Started</Button>
                </Link>
              </div>
            </div>
          )}
        </div>
      )}
    </nav>
  );
}
