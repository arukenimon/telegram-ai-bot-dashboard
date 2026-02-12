"use client";

import { useEffect, useState, useCallback } from "react";
import { createClient } from "@/lib/supabase-browser";
import type { DashboardStats, UsageTrend, RecentActivity, Bot } from "@/types";
import type { PerBotStat } from "@/app/api/analytics/bot-stats/route";
import { StatCard } from "@/components/dashboard/stat-card";
import { UsageChart } from "@/components/dashboard/usage-chart";
import { ActivityFeed } from "@/components/dashboard/activity-feed";
import { TokenUsageRing } from "@/components/dashboard/token-usage-ring";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/utils";
import {
  MessageSquare,
  Users,
  Zap,
  Bot as BotIcon,
  ArrowRight,
  Plus,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { UserClientController } from "@/controllers/User/_clientController";
import { UserAuth } from "@/components/contexts/AuthContextProvider";

/**
 * Dashboard overview page — shows key metrics, charts, and recent activity.
 */
const SUBSCRIPTION_URL = "/dashboard/subscription";

export default function DashboardOverviewPage() {
  const supabase = createClient();
  const router = useRouter();
  const { user } = UserAuth();
  const userController = new UserClientController();

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [trends, setTrends] = useState<UsageTrend[]>([]);
  const [activities, setActivities] = useState<RecentActivity[]>([]);
  const [bots, setBots] = useState<Bot[]>([]);
  const [botStats, setBotStats] = useState<Record<string, PerBotStat>>({});
  const [loading, setLoading] = useState(true);
  const [freePlanModalOpen, setFreePlanModalOpen] = useState(false);

  const { data: subscription } = useQuery({
    queryKey: ["subscription", user?.id],
    queryFn: () => userController.getUserSubscription(),
    enabled: !!user?.id,
  });

  const isFreePlan = !subscription || subscription?.plan === "free";
  const atBotLimit = isFreePlan && bots.length >= 1;

  const fetchData = useCallback(async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) return;

    const headers = {
      Authorization: `Bearer ${session.access_token}`,
    };

    // Fetch all data in parallel
    const [statsRes, trendsRes, activityRes, botsRes, botStatsRes] =
      await Promise.allSettled([
        fetch("/api/analytics/stats", { headers }),
        fetch("/api/analytics/usage?days=30", { headers }),
        fetch("/api/analytics/activity?limit=10", { headers }),
        supabase
          .from("bots")
          .select("*")
          .not("status", "eq", "deleted")
          .order("created_at", { ascending: false }),
        fetch("/api/analytics/bot-stats", { headers }),
      ]);

    if (statsRes.status === "fulfilled" && statsRes.value.ok) {
      const data = await statsRes.value.json();
      if (data.success) setStats(data.data);
    }

    if (trendsRes.status === "fulfilled" && trendsRes.value.ok) {
      const data = await trendsRes.value.json();
      if (data.success) setTrends(data.data);
    }

    if (activityRes.status === "fulfilled" && activityRes.value.ok) {
      const data = await activityRes.value.json();
      if (data.success) setActivities(data.data);
    }

    if (botsRes.status === "fulfilled" && botsRes.value.data) {
      setBots(botsRes.value.data as Bot[]);
    }

    if (botStatsRes.status === "fulfilled" && botStatsRes.value.ok) {
      const data = await botStatsRes.value.json();
      if (data.success) setBotStats(data.data);
    }

    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 30_000);
    return () => clearInterval(interval);
  }, [fetchData]);

  function formatNumber(n: number): string {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
    return n.toLocaleString();
  }

  /** Get per-bot computed stats, falling back to bot table columns */
  function getBotMessages(bot: Bot): number {
    return botStats[bot.id]?.messages ?? bot.total_messages ?? 0;
  }

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        {/* Page Header */}
        <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-white">Dashboard</h1>
            <p className="mt-1 text-sm text-gray-500">
              Overview of your bot performance and usage analytics.
            </p>
          </div>
          <Link
            href="/dashboard/analytics"
            className="flex items-center gap-1.5 text-sm text-teal-400 hover:text-teal-300 transition-colors self-start sm:self-center"
          >
            View detailed analytics <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* Stats Grid */}
        <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {loading ? (
            <>
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="rounded-xl border border-[#2a2a2a] bg-[#1e1e1e] p-5">
                  <Skeleton className="h-3 w-20 mb-2" />
                  <Skeleton className="h-7 w-16 mb-1" />
                  <Skeleton className="h-3 w-24" />
                </div>
              ))}
            </>
          ) : (
            <>
              <StatCard
                title="Total Bots"
                value={stats?.totalBots || 0}
                subtitle={`${stats?.runningBots || 0} running`}
                icon={BotIcon}
                color="teal"
              />
              <StatCard
                title="Messages"
                value={formatNumber(stats?.totalMessages || 0)}
                subtitle={`${formatNumber(stats?.messagesLast24h || 0)} today`}
                icon={MessageSquare}
                color="blue"
                trend={
                  stats?.messagesLast24h
                    ? { value: stats.messagesLast24h, label: "today" }
                    : undefined
                }
              />
              <StatCard
                title="Unique Users"
                value={formatNumber(stats?.uniqueUsers || 0)}
                icon={Users}
                color="purple"
                tooltip="Total number of distinct Telegram users who have sent at least one message to any of your bots."
              />
              <StatCard
                title="Tokens Used"
                value={
                  stats?.hasTokenData
                    ? formatNumber(stats.totalTokens)
                    : "No data"
                }
                subtitle={
                  stats?.hasTokenData
                    ? `${formatNumber(stats?.tokensLast24h || 0)} today`
                    : "Token tracking not available"
                }
                icon={Zap}
                color="amber"
                tooltip="Total AI tokens consumed across all bots. Tokens are the units of text the AI model processes — more tokens = more AI usage and cost."
              />
            </>
          )}
        </div>

        {/* Charts + Token Ring Row — equal height containers */}
        <div className="mb-6 grid gap-4 lg:grid-cols-3 lg:items-stretch">
          <div className="lg:col-span-2 flex flex-col min-h-0">
            {loading ? (
              <div className="rounded-xl border border-[#2a2a2a] bg-[#1e1e1e] p-5 flex-1 min-h-[240px]">
                <Skeleton className="h-4 w-32 mb-4" />
                <Skeleton className="h-40 w-full" />
              </div>
            ) : (
              <div className="flex-1 min-h-[240px]">
                <UsageChart data={trends} metric="messages" />
              </div>
            )}
          </div>
          <div className="flex flex-col min-h-0">
            {loading ? (
              <div className="rounded-xl border border-[#2a2a2a] bg-[#1e1e1e] p-5 flex-1 min-h-[240px] flex items-center justify-center">
                <Skeleton className="h-28 w-28 rounded-full" />
              </div>
            ) : (
              <div className="flex-1 min-h-[240px]">
                <TokenUsageRing
                  inputTokens={stats?.totalInputTokens || 0}
                  outputTokens={stats?.totalOutputTokens || 0}
                  hasData={stats?.hasTokenData ?? false}
                />
              </div>
            )}
          </div>
        </div>

        {/* Bots + Activity Row — equal height containers */}
        <div className="grid gap-4 lg:grid-cols-3 lg:items-stretch">
          {/* Bot Quick List */}
          <div className="lg:col-span-2 flex flex-col min-h-0">
            <div className="rounded-xl border border-[#2a2a2a] bg-[#1e1e1e] p-5 flex-1 flex flex-col min-h-[280px]">
              <div className="mb-4 flex items-center justify-between gap-3">
                <h3 className="text-sm font-medium text-white">Your Bots</h3>
                {!loading && bots.length > 0 && (
                  <Link
                    href="/dashboard/bots"
                    className="flex items-center gap-1 text-xs text-teal-400 hover:text-teal-300 transition-colors"
                  >
                    View all <ArrowRight className="h-3 w-3" />
                  </Link>
                )}
              </div>

              {loading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="flex items-center gap-3">
                      <Skeleton className="h-3 w-3 rounded-full" />
                      <Skeleton className="h-4 w-32" />
                      <div className="flex-1" />
                      <Skeleton className="h-4 w-16" />
                    </div>
                  ))}
                </div>
              ) : bots.length === 0 ? (
                <div className="py-8 text-center">
                  <BotIcon className="mx-auto h-8 w-8 text-gray-600" />
                  <p className="mt-2 text-sm text-gray-400">No bots yet</p>
                  <p className="mt-1 text-xs text-gray-500">
                    Create your first AI-powered Telegram bot to get started.
                  </p>
                  <Link href="/dashboard/create">
                    <Button size="sm" className="mt-4 flex items-center gap-2 mx-auto">
                      <Sparkles className="h-4 w-4" />
                      Create Your First Bot
                    </Button>
                  </Link>
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    {bots.slice(0, 5).map((bot) => (
                      <Link
                        key={bot.id}
                        href={`/dashboard/bots/${bot.id}`}
                        className="flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-[#252525]"
                      >
                        <Badge status={bot.status} />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-white truncate">
                            {bot.name}
                          </p>
                          {bot.telegram_bot_username && (
                            <p className="text-xs text-gray-500">
                              @{bot.telegram_bot_username}
                            </p>
                          )}
                        </div>
                        <div className="text-right">
                          <p className="text-xs text-gray-400">
                            {formatNumber(getBotMessages(bot))} msgs
                          </p>
                          <p className="text-[10px] text-gray-600">
                            {formatDate(bot.created_at)}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                  <div className="mt-5 pt-4 border-t border-[#2a2a2a] flex justify-center">
                    <Button
                      size="sm"
                      variant="primary"
                      className="flex items-center gap-1.5"
                      onClick={() => {
                        if (atBotLimit) {
                          setFreePlanModalOpen(true);
                        } else {
                          router.push("/dashboard/create");
                        }
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add New Bot
                    </Button>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Activity Feed */}
          <div className="flex flex-col min-h-0">
            <ActivityFeed activities={activities} loading={loading} />
          </div>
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
                  Free accounts are limited to <span className="font-medium text-white">1 bot</span>.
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
      </div>
    </div>
  );
}
