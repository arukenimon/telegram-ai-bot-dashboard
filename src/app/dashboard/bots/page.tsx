"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";
import type { Bot } from "@/types";
import { BotCard } from "@/components/dashboard/bot-card";
import { BotCardSkeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ToastContainer } from "@/components/ui/toast-container";
import { useToast } from "@/hooks/use-toast";
import { Bot as BotIcon, Plus, Search, Sparkles } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { UserClientController } from "@/controllers/User/_clientController";
import { UserAuth } from "@/components/contexts/AuthContextProvider";
import Link from "next/link";

const SUBSCRIPTION_URL = "/dashboard/subscription";

/**
 * Bots management page — shows all bots with link to details (full controls on detail page).
 */
export default function BotsPage() {
  const [bots, setBots] = useState<Bot[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [freePlanModalOpen, setFreePlanModalOpen] = useState(false);
  const { toasts, addToast, removeToast } = useToast();
  const supabase = createClient();
  const router = useRouter();
  const { user } = UserAuth();
  const userController = new UserClientController();

  const { data: subscription } = useQuery({
    queryKey: ["subscription", user?.id],
    queryFn: () => userController.getUserSubscription(),
    enabled: !!user?.id,
  });

  const isFreePlan = !subscription || subscription?.plan === "free";
  const atBotLimit = isFreePlan && bots.length >= 1;

  function handleNewBotClick() {
    if (atBotLimit) {
      setFreePlanModalOpen(true);
    } else {
      router.push("/dashboard/create");
    }
  }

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
          <Button onClick={handleNewBotClick}>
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
                <Button onClick={handleNewBotClick}>
                  <Sparkles className="h-4 w-4" />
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
              <BotCard key={bot.id} bot={bot} />
            ))}
          </div>
        )}
      </div>

        {/* Free Plan Limit Modal */}
        <Modal
          open={freePlanModalOpen}
          onClose={() => setFreePlanModalOpen(false)}
          title="Upgrade to Add More Bots"
        >
          <div className="space-y-5">
            <div className="flex items-start gap-4 rounded-lg bg-[#252525]/50 p-4 border border-[#2a2a2a]">
              <div className="rounded-full p-2.5 bg-amber-500/10 shrink-0">
                <Sparkles className="h-5 w-5 text-amber-400" />
              </div>
              <div>
                <p className="text-sm text-gray-300 leading-relaxed">
                  You&apos;re currently on the <span className="font-medium text-white">Free plan</span>.
                  Free accounts are limited to <span className="font-medium text-white">1 bot</span> per account.
                </p>
                <p className="mt-2 text-sm text-gray-400">
                  Subscribe to Pro or Enterprise to create more bots and unlock advanced features.
                </p>
              </div>
            </div>

            <div className="flex flex-col-reverse sm:flex-row gap-3 justify-end">
              <Button
                variant="ghost"
                size="md"
                onClick={() => setFreePlanModalOpen(false)}
                className="sm:order-2"
              >
                Cancel
              </Button>
              <Link href={SUBSCRIPTION_URL} className="sm:order-1">
                <Button
                  variant="primary"
                  size="md"
                  className="w-full sm:w-auto"
                  onClick={() => setFreePlanModalOpen(false)}
                >
                  View Plans & Subscribe
                </Button>
              </Link>
            </div>
          </div>
        </Modal>

      <ToastContainer toasts={toasts} onDismiss={removeToast} />
    </div>
  );
}
