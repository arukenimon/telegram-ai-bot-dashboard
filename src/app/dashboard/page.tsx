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
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate } from "@/utils";
import {
  MessageSquare,
  Users,
  Zap,
  Bot as BotIcon,
  TrendingUp,
  Clock,
  ArrowRight,
  Info,
} from "lucide-react";
import Link from "next/link";

/**
 * Dashboard overview page — shows key metrics, charts, and recent activity.
 */
export default function DashboardOverviewPage() {
  const supabase = createClient();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [trends, setTrends] = useState<UsageTrend[]>([]);
  const [activities, setActivities] = useState<RecentActivity[]>([]);
  const [bots, setBots] = useState<Bot[]>([]);
  const [botStats, setBotStats] = useState<Record<string, PerBotStat>>({});
  const [loading, setLoading] = useState(true);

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
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-white">Dashboard</h1>
          <p className="mt-1 text-sm text-gray-500">
            Overview of your bot performance and usage analytics.
          </p>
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

        {/* Charts + Token Ring Row */}
        <div className="mb-6 grid gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">
            {loading ? (
              <div className="rounded-xl border border-[#2a2a2a] bg-[#1e1e1e] p-5">
                <Skeleton className="h-4 w-32 mb-4" />
                <Skeleton className="h-40 w-full" />
              </div>
            ) : (
              <UsageChart data={trends} metric="messages" />
            )}
          </div>
          <div>
            {loading ? (
              <div className="rounded-xl border border-[#2a2a2a] bg-[#1e1e1e] p-5">
                <Skeleton className="h-4 w-24 mb-4" />
                <Skeleton className="h-28 w-28 mx-auto rounded-full" />
              </div>
            ) : (
              <TokenUsageRing
                inputTokens={stats?.totalInputTokens || 0}
                outputTokens={stats?.totalOutputTokens || 0}
                hasData={stats?.hasTokenData ?? false}
              />
            )}
          </div>
        </div>

        {/* Bots + Activity Row */}
        <div className="grid gap-4 lg:grid-cols-3">
          {/* Bot Quick List */}
          <div className="lg:col-span-2">
            <div className="rounded-xl border border-[#2a2a2a] bg-[#1e1e1e] p-5">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-sm font-medium text-white">Your Bots</h3>
                <Link
                  href="/dashboard/bots"
                  className="flex items-center gap-1 text-xs text-teal-400 hover:text-teal-300 transition-colors"
                >
                  View all <ArrowRight className="h-3 w-3" />
                </Link>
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
                  <Link href="/dashboard/create">
                    <Button size="sm" className="mt-3">
                      Create Your First Bot
                    </Button>
                  </Link>
                </div>
              ) : (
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
              )}
            </div>
          </div>

          {/* Activity Feed */}
          <ActivityFeed activities={activities} loading={loading} />
        </div>

        {/* Quick Stats Row */}
        {!loading && stats && (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {/* Avg Response Time */}
            <div className="rounded-xl border border-[#2a2a2a] bg-[#1e1e1e] p-5 transition-colors hover:border-[#333]">
              <div className="flex items-start justify-between">
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5">
                    <p className="text-xs font-medium uppercase tracking-wider text-gray-500">
                      Avg Response
                    </p>
                    <div className="group relative">
                      <Info className="h-3 w-3 text-gray-600 cursor-help" />
                      <div className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-48 rounded-lg bg-[#333] p-2 text-[10px] text-gray-300 opacity-0 transition-opacity group-hover:opacity-100 z-10">
                        Average time your bot takes to reply to a message.
                        Requires webhook integration to track.
                      </div>
                    </div>
                  </div>
                  <p className="text-2xl font-bold text-white">
                    {stats.avgResponseTime > 0
                      ? `${(stats.avgResponseTime / 1000).toFixed(1)}s`
                      : "N/A"}
                  </p>
                  <p className="text-xs text-gray-500">
                    {stats.avgResponseTime > 0
                      ? "avg per message"
                      : "Not tracked yet"}
                  </p>
                </div>
                <div className="rounded-lg p-2.5 bg-green-500/10">
                  <Clock className="h-5 w-5 text-green-400" />
                </div>
              </div>
            </div>

            <StatCard
              title="Input Tokens"
              value={
                stats.hasTokenData
                  ? formatNumber(stats.totalInputTokens)
                  : "N/A"
              }
              subtitle={
                stats.hasTokenData ? "prompt tokens" : "Not tracked yet"
              }
              icon={TrendingUp}
              color="teal"
              tooltip="Tokens sent TO the AI model (your bot's system prompt + the user's message). Higher input tokens mean longer conversations or more context."
            />
            <StatCard
              title="Output Tokens"
              value={
                stats.hasTokenData
                  ? formatNumber(stats.totalOutputTokens)
                  : "N/A"
              }
              subtitle={
                stats.hasTokenData ? "completion tokens" : "Not tracked yet"
              }
              icon={TrendingUp}
              color="purple"
              tooltip="Tokens generated BY the AI model (the bot's reply). Higher output tokens mean longer, more detailed responses from your bot."
            />
            <StatCard
              title="Running Bots"
              value={`${stats.runningBots}/${stats.totalBots}`}
              icon={BotIcon}
              color="green"
            />
          </div>
        )}
      </div>
    </div>
  );
}
