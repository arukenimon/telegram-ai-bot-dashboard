"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";
import type { Bot, BotAction } from "@/types";
import { BotCard } from "@/components/dashboard/bot-card";
import { BotCardSkeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { ToastContainer } from "@/components/ui/toast-container";
import { useToast } from "@/hooks/use-toast";
import { Bot as BotIcon, Plus, Search } from "lucide-react";

/**
 * Bots management page — shows all bots with full management controls.
 */
export default function BotsPage() {
  const [bots, setBots] = useState<Bot[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const { toasts, addToast, removeToast } = useToast();
  const supabase = createClient();
  const router = useRouter();

  const loadBots = useCallback(async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      router.push("/signin");
      return;
    }

    const { data, error } = await supabase
      .from("bots")
      .select("*")
      .not("status", "eq", "deleted")
      .order("created_at", { ascending: false });

    if (error) {
      addToast("Failed to load bots", "error");
      return;
    }

    if (data) setBots(data as Bot[]);
    setLoading(false);
  }, [supabase, router, addToast]);

  useEffect(() => {
    loadBots();
    const interval = setInterval(loadBots, 15_000);
    return () => clearInterval(interval);
  }, [loadBots]);

  async function handleAction(botId: string, action: BotAction) {
    setActionLoading(`${botId}-${action}`);

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      addToast("Session expired. Please sign in again.", "error");
      return;
    }

    try {
      const res = await fetch(`/api/bots/${botId}/action`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ action }),
      });

      const result = await res.json();

      if (!res.ok) {
        throw new Error(result.error || `Failed to ${action}`);
      }

      addToast(
        `Bot ${action === "delete" ? "deleted" : action + "ed"} successfully`,
        "success"
      );

      await loadBots();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : `Failed to ${action}`;
      addToast(message, "error");
    } finally {
      setActionLoading(null);
    }
  }

  const filteredBots = bots.filter(
    (bot) =>
      bot.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      bot.telegram_bot_username
        ?.toLowerCase()
        .includes(searchQuery.toLowerCase())
  );

  const runningCount = bots.filter((b) => b.status === "running").length;

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Bots</h1>
            <p className="mt-1 text-sm text-gray-500">
              {runningCount} of {bots.length} bot{bots.length !== 1 ? "s" : ""}{" "}
              running
            </p>
          </div>
          <Button onClick={() => router.push("/dashboard/create")}>
            <Plus className="h-4 w-4" />
            New Bot
          </Button>
        </div>

        {/* Search */}
        {bots.length > 0 && (
          <div className="relative mb-4">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
            <input
              type="text"
              placeholder="Search bots..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full rounded-lg border border-[#2a2a2a] bg-[#1e1e1e] py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-gray-500 focus:border-teal-500/50 focus:outline-none focus:ring-1 focus:ring-teal-500/50"
            />
          </div>
        )}

        {/* Bot List */}
        {loading ? (
          <div className="space-y-4">
            <BotCardSkeleton />
            <BotCardSkeleton />
            <BotCardSkeleton />
          </div>
        ) : filteredBots.length === 0 ? (
          bots.length === 0 ? (
            <div className="py-20 text-center">
              <BotIcon className="mx-auto h-12 w-12 text-gray-600" />
              <p className="mt-4 text-gray-400">No bots yet</p>
              <p className="mt-1 text-sm text-gray-600">
                Launch your first AI-powered Telegram bot in under 60 seconds.
              </p>
              <div className="mt-6">
                <Button onClick={() => router.push("/dashboard/create")}>
                  Create Your First Bot
                </Button>
              </div>
            </div>
          ) : (
            <div className="py-12 text-center">
              <Search className="mx-auto h-8 w-8 text-gray-600" />
              <p className="mt-2 text-gray-400">
                No bots matching &ldquo;{searchQuery}&rdquo;
              </p>
            </div>
          )
        ) : (
          <div className="space-y-4">
            {filteredBots.map((bot) => (
              <BotCard
                key={bot.id}
                bot={bot}
                onAction={handleAction}
                actionLoading={actionLoading}
              />
            ))}
          </div>
        )}
      </div>

      <ToastContainer toasts={toasts} onDismiss={removeToast} />
    </div>
  );
}
