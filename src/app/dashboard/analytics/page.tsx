"use client";

import { useEffect, useState, useCallback } from "react";
import { createClient } from "@/lib/supabase-browser";
import type { UsageTrend, Bot, DashboardStats } from "@/types";
import type { PerBotStat } from "@/app/api/analytics/bot-stats/route";
import { UsageChart } from "@/components/dashboard/usage-chart";
import { TokenUsageRing } from "@/components/dashboard/token-usage-ring";
import { StatCard } from "@/components/dashboard/stat-card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  MessageSquare,
  Users,
  Zap,
  Clock,
  BarChart3,
  Info,
} from "lucide-react";

/**
 * Analytics page — detailed usage trends, token usage, and per-bot breakdown.
 */
export default function AnalyticsPage() {
  const supabase = createClient();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [trends, setTrends] = useState<UsageTrend[]>([]);
  const [bots, setBots] = useState<Bot[]>([]);
  const [botStats, setBotStats] = useState<Record<string, PerBotStat>>({});
  const [selectedBotId, setSelectedBotId] = useState<string>("");
  const [days, setDays] = useState(30);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) return;

    const headers = {
      Authorization: `Bearer ${session.access_token}`,
    };

    const botParam = selectedBotId ? `&botId=${selectedBotId}` : "";

    const [statsRes, trendsRes, botsRes, botStatsRes] =
      await Promise.allSettled([
        fetch("/api/analytics/stats", { headers }),
        fetch(`/api/analytics/usage?days=${days}${botParam}`, { headers }),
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

    if (botsRes.status === "fulfilled" && botsRes.value.data) {
      setBots(botsRes.value.data as Bot[]);
    }

    if (botStatsRes.status === "fulfilled" && botStatsRes.value.ok) {
      const data = await botStatsRes.value.json();
      if (data.success) setBotStats(data.data);
    }

    setLoading(false);
  }, [supabase, selectedBotId, days]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  function formatNumber(n: number): string {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
    return n.toLocaleString();
  }

  /** Get computed stats for a bot, falling back to bots table columns */
  function getStatFor(bot: Bot): PerBotStat {
    return (
      botStats[bot.id] ?? {
        bot_id: bot.id,
        messages: bot.total_messages || 0,
        uniqueUsers: bot.unique_users || 0,
        inputTokens: bot.total_input_tokens || 0,
        outputTokens: bot.total_output_tokens || 0,
        hasTokenData: false,
      }
    );
  }

  // Sort bots by computed message count (descending)
  const sortedBots = [...bots].sort((a, b) => {
    const aMsg = getStatFor(a).messages;
    const bMsg = getStatFor(b).messages;
    return bMsg - aMsg;
  });

  // Check if any bot has token data
  const anyTokenData =
    stats?.hasTokenData ||
    Object.values(botStats).some((s) => s.hasTokenData);

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Analytics</h1>
            <p className="mt-1 text-sm text-gray-500">
              Deep dive into your bot performance and token usage.
            </p>
          </div>

          {/* Filters */}
          <div className="flex items-center gap-3">
            <select
              value={selectedBotId}
              onChange={(e) => {
                setSelectedBotId(e.target.value);
                setLoading(true);
              }}
              className="rounded-lg border border-[#2a2a2a] bg-[#1e1e1e] px-3 py-2 text-sm text-white focus:border-teal-500/50 focus:outline-none"
            >
              <option value="">All Bots</option>
              {bots.map((bot) => (
                <option key={bot.id} value={bot.id}>
                  {bot.name}
                </option>
              ))}
            </select>

            <select
              value={days}
              onChange={(e) => {
                setDays(parseInt(e.target.value));
                setLoading(true);
              }}
              className="rounded-lg border border-[#2a2a2a] bg-[#1e1e1e] px-3 py-2 text-sm text-white focus:border-teal-500/50 focus:outline-none"
            >
              <option value={7}>7 days</option>
              <option value={14}>14 days</option>
              <option value={30}>30 days</option>
              <option value={90}>90 days</option>
            </select>
          </div>
        </div>

        {/* Quick Stats */}
        <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          {loading ? (
            <>
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="rounded-xl border border-[#2a2a2a] bg-[#1e1e1e] p-5"
                >
                  <Skeleton className="h-3 w-20 mb-2" />
                  <Skeleton className="h-7 w-16 mb-1" />
                </div>
              ))}
            </>
          ) : (
            <>
              <StatCard
                title="Total Messages"
                value={formatNumber(stats?.totalMessages || 0)}
                subtitle={`${formatNumber(stats?.messagesLast24h || 0)} today`}
                icon={MessageSquare}
                color="blue"
                tooltip="Total messages handled across all your bots. Includes both user messages and bot replies."
              />
              <StatCard
                title="Total Tokens"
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
              <StatCard
                title="Unique Users"
                value={formatNumber(stats?.uniqueUsers || 0)}
                icon={Users}
                color="purple"
                tooltip="Total number of distinct Telegram users who have sent at least one message to any of your bots."
              />
              {/* Avg Response with tooltip */}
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
                          Average time your bot takes to reply. Requires webhook
                          integration or chat_messages data to track.
                        </div>
                      </div>
                    </div>
                    <p className="text-2xl font-bold text-white">
                      {stats?.avgResponseTime && stats.avgResponseTime > 0
                        ? `${(stats.avgResponseTime / 1000).toFixed(1)}s`
                        : "N/A"}
                    </p>
                    <p className="text-xs text-gray-500">
                      {stats?.avgResponseTime && stats.avgResponseTime > 0
                        ? "avg per message"
                        : "Not tracked yet"}
                    </p>
                  </div>
                  <div className="rounded-lg p-2.5 bg-green-500/10">
                    <Clock className="h-5 w-5 text-green-400" />
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Charts Grid */}
        <div className="mb-6 grid gap-4 lg:grid-cols-2">
          {loading ? (
            <>
              <div className="rounded-xl border border-[#2a2a2a] bg-[#1e1e1e] p-5">
                <Skeleton className="h-4 w-32 mb-4" />
                <Skeleton className="h-40 w-full" />
              </div>
              <div className="rounded-xl border border-[#2a2a2a] bg-[#1e1e1e] p-5">
                <Skeleton className="h-4 w-32 mb-4" />
                <Skeleton className="h-40 w-full" />
              </div>
            </>
          ) : (
            <>
              <UsageChart data={trends} metric="messages" />
              <UsageChart data={trends} metric="tokens" />
            </>
          )}
        </div>

        {/* Token Ring + Users Chart */}
        <div className="mb-6 grid gap-4 lg:grid-cols-3">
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
          <div className="lg:col-span-2">
            {loading ? (
              <div className="rounded-xl border border-[#2a2a2a] bg-[#1e1e1e] p-5">
                <Skeleton className="h-4 w-32 mb-4" />
                <Skeleton className="h-40 w-full" />
              </div>
            ) : (
              <UsageChart data={trends} metric="users" />
            )}
          </div>
        </div>

        {/* Per-Bot Breakdown */}
        {!loading && sortedBots.length > 0 && (
          <div className="rounded-xl border border-[#2a2a2a] bg-[#1e1e1e] p-5">
            <h3 className="mb-4 flex items-center gap-2 text-sm font-medium text-white">
              <BarChart3 className="h-4 w-4 text-teal-400" />
              Per-Bot Breakdown
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#2a2a2a]">
                    <th className="py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                      Bot
                    </th>
                    <th className="py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">
                      Messages
                    </th>
                    <th className="py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">
                      <div className="flex items-center justify-end gap-1">
                        Input Tokens
                        {!anyTokenData && (
                          <div className="group relative">
                            <Info className="h-3 w-3 text-gray-600 cursor-help" />
                            <div className="pointer-events-none absolute bottom-full right-0 mb-2 w-40 rounded-lg bg-[#333] p-2 text-[10px] text-gray-300 opacity-0 transition-opacity group-hover:opacity-100 z-10">
                              No token data available yet
                            </div>
                          </div>
                        )}
                      </div>
                    </th>
                    <th className="py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">
                      Output Tokens
                    </th>
                    <th className="py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">
                      Users
                    </th>
                    <th className="py-3 text-right text-xs font-medium uppercase tracking-wider text-gray-500">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2a2a2a]">
                  {sortedBots.map((bot) => {
                    const computed = getStatFor(bot);
                    const botTotalTokens =
                      computed.inputTokens + computed.outputTokens;
                    const maxTokens = Math.max(
                      ...sortedBots.map((b) => {
                        const s = getStatFor(b);
                        return s.inputTokens + s.outputTokens;
                      }),
                      1
                    );
                    const tokenPct = (botTotalTokens / maxTokens) * 100;
                    const maxMsgs = Math.max(
                      ...sortedBots.map((b) => getStatFor(b).messages),
                      1
                    );
                    const msgPct = (computed.messages / maxMsgs) * 100;

                    return (
                      <tr
                        key={bot.id}
                        className="group hover:bg-[#252525] transition-colors"
                      >
                        <td className="py-3">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-white">
                              {bot.name}
                            </span>
                            {bot.telegram_bot_username && (
                              <span className="text-xs text-gray-500">
                                @{bot.telegram_bot_username}
                              </span>
                            )}
                          </div>
                          {/* Activity bar (based on messages) */}
                          <div className="mt-1 h-1 w-full max-w-[120px] rounded-full bg-[#252525]">
                            <div
                              className="h-full rounded-full bg-teal-500/40"
                              style={{ width: `${msgPct}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-3 text-right text-gray-300">
                          {formatNumber(computed.messages)}
                        </td>
                        <td className="py-3 text-right text-gray-300">
                          {computed.hasTokenData
                            ? formatNumber(computed.inputTokens)
                            : (
                              <span className="text-gray-600 text-xs">
                                N/A
                              </span>
                            )}
                        </td>
                        <td className="py-3 text-right text-gray-300">
                          {computed.hasTokenData
                            ? formatNumber(computed.outputTokens)
                            : (
                              <span className="text-gray-600 text-xs">
                                N/A
                              </span>
                            )}
                        </td>
                        <td className="py-3 text-right text-gray-300">
                          {formatNumber(computed.uniqueUsers)}
                        </td>
                        <td className="py-3 text-right">
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-medium ${
                              bot.status === "running"
                                ? "text-green-400"
                                : bot.status === "error"
                                  ? "text-red-400"
                                  : "text-gray-400"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                bot.status === "running"
                                  ? "bg-green-400 animate-pulse"
                                  : bot.status === "error"
                                    ? "bg-red-400"
                                    : "bg-gray-500"
                              }`}
                            />
                            {bot.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Token data notice */}
            {!anyTokenData && (
              <div className="mt-4 flex items-start gap-2 rounded-lg bg-amber-500/5 border border-amber-500/10 px-3 py-2.5">
                <Info className="h-4 w-4 text-amber-400 mt-0.5 shrink-0" />
                <p className="text-xs text-gray-400">
                  <span className="text-amber-400 font-medium">Token data not available.</span>{" "}
                  Your bot host doesn&apos;t currently report token usage. To enable token
                  tracking, configure your bot to send usage data via the webhook
                  endpoint or store token counts in the{" "}
                  <code className="text-gray-300">bot_logs.metadata</code>{" "}
                  or <code className="text-gray-300">usage</code> table.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
