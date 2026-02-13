"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter, useParams } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";
import type { Bot, BotAction, BotSession, UsageTrend } from "@/types";
import { UsageChart } from "@/components/dashboard/usage-chart";
import { TokenUsageRing } from "@/components/dashboard/token-usage-ring";
import { StatCard } from "@/components/dashboard/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { BotConfigForm } from "@/components/dashboard/bot-config-form";
import { Skeleton } from "@/components/ui/skeleton";
import { ToastContainer } from "@/components/ui/toast-container";
import { useToast } from "@/hooks/use-toast";
import { formatDate, formatNumber } from "@/utils";
import { getModelDisplayName } from "@/lib/ai-models";
import type { PerBotStat } from "@/app/api/analytics/bot-stats/route";
import {
  ArrowLeft,
  MessageSquare,
  Users,
  Zap,
  Clock,
  Settings,
  Play,
  Square,
  RefreshCw,
  Trash2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import Link from "next/link";

/**
 * Bot detail page — per-bot analytics and management.
 */
export default function BotDetailPage() {
  const router = useRouter();
  const params = useParams();
  const botId = params.botId as string;
  const supabase = createClient();
  const { toasts, addToast, removeToast } = useToast();

  const [bot, setBot] = useState<Bot | null>(null);
  const [computed, setComputed] = useState<PerBotStat | null>(null);
  const [sessions, setSessions] = useState<BotSession[]>([]);
  const [trends, setTrends] = useState<UsageTrend[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [sessionsPage, setSessionsPage] = useState(1);

  const SESSIONS_PER_PAGE = 10;
  const totalSessionsPages = Math.max(1, Math.ceil(sessions.length / SESSIONS_PER_PAGE));
  const paginatedSessions = sessions.slice(
    (sessionsPage - 1) * SESSIONS_PER_PAGE,
    sessionsPage * SESSIONS_PER_PAGE
  );

  const fetchData = useCallback(async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      router.push("/signin");
      return;
    }

    // Fetch bot data
    const { data: botData, error: botError } = await supabase
      .from("bots")
      .select("*")
      .eq("id", botId)
      .single();

    if (botError || !botData) {
      addToast("Bot not found", "error");
      router.push("/dashboard/bots");
      return;
    }

    setBot(botData as Bot);

    // Fetch sessions (enough for pagination)
    const { data: sessionsData } = await supabase
      .from("bot_sessions")
      .select("*")
      .eq("bot_id", botId)
      .order("last_message_at", { ascending: false })
      .limit(100);

    if (sessionsData) setSessions(sessionsData as BotSession[]);

    // Fetch usage trends + bot-stats in parallel
    const [trendsRes, botStatsRes] = await Promise.allSettled([
      fetch(`/api/analytics/usage?days=30&botId=${botId}`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      }),
      fetch("/api/analytics/bot-stats", {
        headers: { Authorization: `Bearer ${session.access_token}` },
      }),
    ]);

    if (trendsRes.status === "fulfilled" && trendsRes.value.ok) {
      const trendsData = await trendsRes.value.json();
      if (trendsData.success) setTrends(trendsData.data);
    }

    if (botStatsRes.status === "fulfilled" && botStatsRes.value.ok) {
      const bsData = await botStatsRes.value.json();
      if (bsData.success && bsData.data[botId]) {
        setComputed(bsData.data[botId]);
      }
    }

    setLoading(false);
  }, [supabase, botId, router, addToast]);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 15_000);
    return () => clearInterval(interval);
  }, [fetchData]);

  useEffect(() => {
    setSessionsPage(1);
  }, [botId]);

  useEffect(() => {
    const maxPage = Math.max(1, Math.ceil(sessions.length / SESSIONS_PER_PAGE));
    if (sessionsPage > maxPage) setSessionsPage(maxPage);
  }, [sessions.length, sessionsPage]);

  async function handleAction(action: BotAction) {
    if (!bot) return;
    setActionLoading(action);

    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
      addToast("Session expired", "error");
      return;
    }

    try {
      const res = await fetch(`/api/bots/${bot.id}/action`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({ action }),
      });

      const result = await res.json();

      if (!res.ok) throw new Error(result.error || `Failed to ${action}`);

      if (action === "delete") {
        addToast("Bot deleted successfully", "success");
        router.push("/dashboard/bots");
        return;
      }

      addToast(`Bot ${action}ed successfully`, "success");
      await fetchData();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : `Failed to ${action}`;
      addToast(message, "error");
    } finally {
      setActionLoading(null);
    }
  }

  if (loading) {
    return (
      <div className="px-4 py-6 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-5xl space-y-6">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-24 w-full rounded-xl" />
          <div className="grid grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-24 rounded-xl" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!bot) return null;

  // Use computed stats from bot_logs, falling back to bots table columns
  const messages = computed?.messages ?? bot.total_messages ?? 0;
  const uniqueUsersCount = computed?.uniqueUsers ?? bot.unique_users ?? 0;
  const inputTokens = computed?.inputTokens ?? bot.total_input_tokens ?? 0;
  const outputTokens = computed?.outputTokens ?? bot.total_output_tokens ?? 0;
  const totalTokens = inputTokens + outputTokens;
  const hasTokenData = computed?.hasTokenData ?? false;

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        {/* Breadcrumb */}
        <Link
          href="/dashboard/bots"
          className="mb-4 inline-flex items-center gap-1.5 text-sm text-gray-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Bots
        </Link>

        {/* Bot Header */}
        <Card className="mb-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-4">
              <Badge status={bot.status} />
              <div>
                <h1 className="text-xl font-bold text-white">{bot.name}</h1>
                {bot.telegram_bot_username && (
                  <p className="mt-0.5 text-sm text-gray-400">
                    @{bot.telegram_bot_username}
                  </p>
                )}
                {bot.ai_model && (
                  <p className="mt-0.5 text-sm text-teal-400/90">
                    AI Model: {getModelDisplayName(bot.ai_model)}
                  </p>
                )}
                <p className="mt-1 text-xs text-gray-500">
                  Created {formatDate(bot.created_at)}
                  {bot.last_health_check &&
                    ` · Last checked ${formatDate(bot.last_health_check)}`}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {bot.status === "stopped" && (
                <Button
                  size="sm"
                  variant="secondary"
                  loading={actionLoading === "start"}
                  onClick={() => handleAction("start")}
                  className="text-green-400"
                >
                  <Play className="h-3.5 w-3.5" />
                  Start
                </Button>
              )}
              {bot.status === "running" && (
                <Button
                  size="sm"
                  variant="secondary"
                  loading={actionLoading === "stop"}
                  onClick={() => handleAction("stop")}
                  className="text-amber-400"
                >
                  <Square className="h-3.5 w-3.5" />
                  Stop
                </Button>
              )}
              {(bot.status === "running" || bot.status === "error") && (
                <Button
                  size="sm"
                  variant="secondary"
                  loading={actionLoading === "restart"}
                  onClick={() => handleAction("restart")}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Restart
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setEditOpen(true)}
              >
                <Settings className="h-3.5 w-3.5" />
                Edit
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={() => setDeleteConfirm(true)}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </Card>

        {/* Stats Grid */}
        <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <StatCard
            title="Messages"
            value={formatNumber(messages)}
            icon={MessageSquare}
            color="blue"
            tooltip="Total messages handled by this bot, including both user messages and bot replies."
          />
          <StatCard
            title="Users"
            value={formatNumber(uniqueUsersCount)}
            icon={Users}
            color="purple"
            tooltip="Number of distinct Telegram users who have chatted with this bot."
          />
          <StatCard
            title="Tokens"
            value={hasTokenData ? formatNumber(totalTokens) : "N/A"}
            subtitle={hasTokenData ? "total tokens" : "Not tracked yet"}
            icon={Zap}
            color="amber"
            tooltip="Total AI tokens consumed by this bot. Includes both input tokens (user messages + prompt) and output tokens (bot replies)."
          />
          <StatCard
            title="Sessions"
            value={sessions.length}
            icon={Clock}
            color="green"
            tooltip="Active conversation sessions. Each unique Telegram chat with this bot counts as one session."
          />
        </div>

        {/* Charts */}
        <div className="mb-6 grid gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <UsageChart data={trends} metric="messages" />
          </div>
          <TokenUsageRing
            inputTokens={inputTokens}
            outputTokens={outputTokens}
            hasData={hasTokenData}
          />
        </div>

        {/* Memory & Skills Section */}
        <div className="mb-6 rounded-xl border border-[#2a2a2a] bg-[#1e1e1e] p-5">
          <h3 className="mb-4 text-sm font-medium text-white">
            AI Memory & Skills
          </h3>
          <p className="mb-4 text-xs text-gray-400">
            Your bot remembers conversations and learns from interactions. View and manage memories, or configure skills.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link href={`/dashboard/bots/${botId}/memory`}>
              <Button variant="secondary" size="sm">
                View Memories
              </Button>
            </Link>
            <Link href={`/dashboard/bots/${botId}/skills`}>
              <Button variant="secondary" size="sm">
                Manage Skills
              </Button>
            </Link>
          </div>
        </div>

        {/* Recent Chat Sessions - Table with Pagination */}
        {sessions.length > 0 && (
          <div className="rounded-xl border border-[#2a2a2a] bg-[#1e1e1e] p-5">
            <h3 className="mb-4 text-sm font-medium text-white">
              Recent Chat Sessions
            </h3>

            {/* Desktop: Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#2a2a2a]">
                    <th className="py-2.5 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                      User
                    </th>
                    <th className="py-2.5 text-right text-xs font-medium uppercase tracking-wider text-gray-500">
                      Messages
                    </th>
                    <th className="py-2.5 text-right text-xs font-medium uppercase tracking-wider text-gray-500">
                      Tokens
                    </th>
                    <th className="py-2.5 text-right text-xs font-medium uppercase tracking-wider text-gray-500">
                      Last Active
                    </th>
                    <th className="py-2.5 text-right text-xs font-medium uppercase tracking-wider text-gray-500">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2a2a2a]">
                  {paginatedSessions.map((session) => (
                    <tr key={session.id} className="hover:bg-[#252525] transition-colors">
                      <td className="py-2.5">
                        <span className="text-white">
                          {session.telegram_username
                            ? `@${session.telegram_username}`
                            : session.telegram_user_id || "Unknown"}
                        </span>
                      </td>
                      <td className="py-2.5 text-right text-gray-300">
                        {session.message_count}
                      </td>
                      <td className="py-2.5 text-right text-gray-300">
                        {formatNumber(
                          session.total_input_tokens +
                            session.total_output_tokens
                        )}
                      </td>
                      <td className="py-2.5 text-right text-gray-400 text-xs">
                        {formatDate(session.last_message_at)}
                      </td>
                      <td className="py-2.5 text-right">
                        <span
                          className={`inline-flex items-center gap-1 text-xs ${
                            session.is_active
                              ? "text-green-400"
                              : "text-gray-500"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              session.is_active
                                ? "bg-green-400 animate-pulse"
                                : "bg-gray-500"
                            }`}
                          />
                          {session.is_active ? "Active" : "Ended"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile: Card layout */}
            <div className="sm:hidden space-y-3">
              {paginatedSessions.map((session) => (
                <div
                  key={session.id}
                  className="rounded-lg border border-[#2a2a2a] bg-[#252525]/30 p-4"
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-medium text-white">
                      {session.telegram_username
                        ? `@${session.telegram_username}`
                        : session.telegram_user_id || "Unknown"}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-xs ${
                        session.is_active
                          ? "text-green-400"
                          : "text-gray-500"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          session.is_active
                            ? "bg-green-400 animate-pulse"
                            : "bg-gray-500"
                        }`}
                      />
                      {session.is_active ? "Active" : "Ended"}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs text-gray-400">
                    <span>Messages: {session.message_count}</span>
                    <span>Tokens: {formatNumber(session.total_input_tokens + session.total_output_tokens)}</span>
                    <span className="col-span-2">Last active: {formatDate(session.last_message_at)}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination */}
            {totalSessionsPages > 1 && (
              <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-[#2a2a2a]">
                <p className="text-xs text-gray-500 order-2 sm:order-1">
                  Page {sessionsPage} of {totalSessionsPages}
                  <span className="ml-2 text-gray-600">
                    ({sessions.length} session{sessions.length !== 1 ? "s" : ""} total)
                  </span>
                </p>
                <div className="flex items-center gap-2 order-1 sm:order-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={sessionsPage <= 1}
                    onClick={() => setSessionsPage((p) => Math.max(1, p - 1))}
                    className="h-8 px-2"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Previous
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={sessionsPage >= totalSessionsPages}
                    onClick={() =>
                      setSessionsPage((p) =>
                        Math.min(totalSessionsPages, p + 1)
                      )
                    }
                    className="h-8 px-2"
                  >
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      <Modal
        open={deleteConfirm}
        onClose={() => setDeleteConfirm(false)}
        title="Delete Bot"
      >
        <p className="text-sm text-gray-400">
          Are you sure you want to permanently delete{" "}
          <strong className="text-white">{bot.name}</strong>? This action cannot
          be undone and the bot will stop responding on Telegram.
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setDeleteConfirm(false)}
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            size="sm"
            loading={actionLoading === "delete"}
            onClick={() => handleAction("delete")}
          >
            Delete Permanently
          </Button>
        </div>
      </Modal>

      {/* Edit Config Modal */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Bot Configuration"
      >
        <BotConfigForm bot={bot} onClose={() => setEditOpen(false)} />
      </Modal>

      <ToastContainer toasts={toasts} onDismiss={removeToast} />
    </div>
  );
}
