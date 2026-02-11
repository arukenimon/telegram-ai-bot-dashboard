"use client";

import { useState, useEffect } from "react";
import { createClient } from "@/lib/supabase-browser";
import { useSidebar } from "@/components/dashboard/sidebar-context";
import { Button } from "@/components/ui/button";
import { Menu, X } from "lucide-react";
import { cn } from "@/utils";
import type { User } from "@supabase/supabase-js";

/**
 * Dashboard top bar — fixed at top, main column only (right of sidebar on desktop).
 * No logo; user and sign out only.
 */
export function DashboardHeader() {
  const { collapsed } = useSidebar();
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
    <header
      className={cn(
        "fixed top-0 right-0 z-30 h-14 sm:h-16 border-b border-[#2a2a2a] bg-[#0a0a0a]/95 backdrop-blur-md transition-[left] duration-200",
        "left-0",
        collapsed ? "lg:left-16" : "lg:left-56"
      )}
    >
      <div className="flex h-full items-center justify-end gap-3 px-4 sm:px-6">
        {/* Desktop: user + sign out */}
        <div className="hidden sm:flex items-center gap-3">
          {user && (
            <>
              <span className="max-w-[180px] truncate text-sm text-gray-500">
                {user.email}
              </span>
              <Button variant="ghost" size="sm" onClick={handleSignOut}>
                Sign Out
              </Button>
            </>
          )}
        </div>

        {/* Mobile menu toggle */}
        <button
          className="sm:hidden text-gray-400 hover:text-white cursor-pointer transition-colors"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="Toggle menu"
        >
          {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile dropdown */}
      {menuOpen && (
        <div className="border-t border-[#2a2a2a] px-4 pb-4 pt-3 sm:hidden">
          {user && (
            <div className="space-y-3">
              <p className="truncate text-sm text-gray-500">{user.email}</p>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleSignOut}
                className="w-full justify-start"
              >
                Sign Out
              </Button>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
