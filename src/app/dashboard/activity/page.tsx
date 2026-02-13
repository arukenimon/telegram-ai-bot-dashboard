"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import { createClient } from "@/lib/supabase-browser";
import type { RecentActivity } from "@/types";
import { formatDate } from "@/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import {
  Play,
  Square,
  RefreshCw,
  AlertTriangle,
  HeartPulse,
  MessageSquare,
  Activity,
  Bot,
  Zap,
  Settings,
  ChevronLeft,
  ChevronRight,
  Filter,
  FileText,
  Copy,
  Check,
  type LucideIcon,
} from "lucide-react";

const ROWS_PER_PAGE = 15;
const LOGS_PAGE_SIZE = 15;

// Aligned with bot_logs.event_type from bot-host + dashboard
const ACTIVITY_TYPES = [
  { value: "", label: "All types" },
  { value: "message_handled", label: "Message" },
  { value: "bot_online", label: "Online" },
  { value: "started", label: "Started" },
  { value: "stopped", label: "Stopped" },
  { value: "restarted", label: "Restarted" },
  { value: "error", label: "Error" },
  { value: "gemini", label: "Gemini API" },
  { value: "health_check", label: "Health Check" },
  // Bot-host error event types (for debugging unresponsive bot)
  { value: "telegram_polling_error", label: "Telegram Polling Error" },
  { value: "telegram_send_error", label: "Telegram Send Error" },
  { value: "telegram_send_photo_error", label: "Telegram Photo Error" },
  { value: "photo_download_error", label: "Photo Download Error" },
  { value: "webhook_error", label: "Webhook Error" },
  { value: "polling_loop_error", label: "Polling Loop Error" },
  { value: "gemini_error", label: "Gemini API Error" },
  { value: "gemini_exception", label: "Gemini Exception" },
  { value: "gemini_image_error", label: "Gemini Image Error" },
  { value: "message_received", label: "Message Received" },
  { value: "gemini_image_no_image", label: "Image Gen (No Image)" },
  { value: "webhook_config_missing", label: "Webhook Config Missing" },
] as const;

const DATE_PRESETS = [
  { value: "", label: "All time" },
  { value: "8h", label: "8 hours ago" },
  { value: "1d", label: "1 day ago" },
  { value: "3d", label: "3 days ago" },
  { value: "1w", label: "1 week ago" },
  { value: "1m", label: "1 month ago" },
  { value: "custom", label: "Specific date" },
] as const;

// Maps bot_logs.event_type to display (message_handled, bot_online, started, etc.)
function getEventDisplay(eventType: string): {
  icon: LucideIcon;
  color: string;
  bgColor: string;
  label: string;
} {
  const n = eventType.toLowerCase();
  // Error types first (most specific)
  if (n.includes("telegram_polling_error"))
    return {
      icon: AlertTriangle,
      color: "text-red-400",
      bgColor: "bg-red-500/10",
      label: "Telegram Polling Error",
    };
  if (
    n.includes("telegram_send_error") ||
    n.includes("telegram_send_photo_error")
  )
    return {
      icon: AlertTriangle,
      color: "text-red-400",
      bgColor: "bg-red-500/10",
      label: "Telegram Send Error",
    };
  if (n.includes("photo_download_error"))
    return {
      icon: AlertTriangle,
      color: "text-red-400",
      bgColor: "bg-red-500/10",
      label: "Photo Download Error",
    };
  if (n.includes("webhook_error"))
    return {
      icon: AlertTriangle,
      color: "text-orange-400",
      bgColor: "bg-orange-500/10",
      label: "Webhook Error",
    };
  if (n.includes("polling_loop_error"))
    return {
      icon: AlertTriangle,
      color: "text-red-400",
      bgColor: "bg-red-500/10",
      label: "Polling Loop Error",
    };
  if (
    n.includes("gemini_error") ||
    n.includes("gemini_exception") ||
    n.includes("gemini_image_error")
  )
    return {
      icon: AlertTriangle,
      color: "text-red-400",
      bgColor: "bg-red-500/10",
      label: "Gemini Error",
    };
  if (n.includes("gemini_image_no_image"))
    return {
      icon: AlertTriangle,
      color: "text-amber-400",
      bgColor: "bg-amber-500/10",
      label: "Image Gen (No Image)",
    };
  if (n.includes("webhook_config_missing"))
    return {
      icon: AlertTriangle,
      color: "text-orange-400",
      bgColor: "bg-orange-500/10",
      label: "Webhook Config Missing",
    };
  if (n.includes("message_received"))
    return {
      icon: MessageSquare,
      color: "text-cyan-400",
      bgColor: "bg-cyan-500/10",
      label: "Message Received",
    };
  if (n.includes("message") || n.includes("handled") || n.includes("chat"))
    return {
      icon: MessageSquare,
      color: "text-blue-400",
      bgColor: "bg-blue-500/10",
      label: "Message",
    };
  if (
    n.includes("bot_online") ||
    (n.includes("online") && !n.includes("gemini"))
  )
    return {
      icon: Play,
      color: "text-green-400",
      bgColor: "bg-green-500/10",
      label: "Online",
    };
  if (n.includes("started") || n.includes("start"))
    return {
      icon: Play,
      color: "text-green-400",
      bgColor: "bg-green-500/10",
      label: "Started",
    };
  if (n.includes("stopped") || n.includes("stop"))
    return {
      icon: Square,
      color: "text-amber-400",
      bgColor: "bg-amber-500/10",
      label: "Stopped",
    };
  if (n.includes("restarted") || n.includes("restart"))
    return {
      icon: RefreshCw,
      color: "text-blue-400",
      bgColor: "bg-blue-500/10",
      label: "Restarted",
    };
  if (n.includes("error") || n.includes("fail") || n.includes("crash"))
    return {
      icon: AlertTriangle,
      color: "text-red-400",
      bgColor: "bg-red-500/10",
      label: "Error",
    };
  if (n.includes("gemini"))
    return {
      icon: Zap,
      color: "text-amber-400",
      bgColor: "bg-amber-500/10",
      label: "Gemini API",
    };
  if (n.includes("health") || n.includes("ping") || n.includes("check"))
    return {
      icon: HeartPulse,
      color: "text-purple-400",
      bgColor: "bg-purple-500/10",
      label: "Health Check",
    };
  if (n.includes("token") || n.includes("usage"))
    return {
      icon: Zap,
      color: "text-amber-400",
      bgColor: "bg-amber-500/10",
      label: "Usage",
    };
  if (n.includes("config") || n.includes("update") || n.includes("setting"))
    return {
      icon: Settings,
      color: "text-gray-400",
      bgColor: "bg-gray-500/10",
      label: "Config",
    };
  return {
    icon: Bot,
    color: "text-teal-400",
    bgColor: "bg-teal-500/10",
    label: eventType
      .replace(/[_-]/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase()),
  };
}

function matchesTypeFilter(event: string, filter: string): boolean {
  if (!filter) return true;
  const n = event.toLowerCase();
  return n.includes(filter.toLowerCase());
}

function matchesDateFilter(
  createdAt: string,
  preset: string,
  customDate?: string,
): boolean {
  if (!preset) return true;
  const ts = new Date(createdAt).getTime();
  const now = Date.now();
  if (preset === "custom") {
    if (!customDate) return true;
    const d = new Date(customDate);
    const start = d.setHours(0, 0, 0, 0);
    const end = d.setHours(23, 59, 59, 999);
    return ts >= start && ts <= end;
  }
  const ms: Record<string, number> = {
    "8h": 8 * 60 * 60 * 1000,
    "1d": 24 * 60 * 60 * 1000,
    "3d": 3 * 24 * 60 * 60 * 1000,
    "1w": 7 * 24 * 60 * 60 * 1000,
    "1m": 30 * 24 * 60 * 60 * 1000,
  };
  const cutoff = now - (ms[preset] ?? 0);
  return ts >= cutoff;
}

type ActivityTab = "all" | "logs";

export default function ActivityPage() {
  const supabase = createClient();
  const [tab, setTab] = useState<ActivityTab>("all");
  const [activities, setActivities] = useState<RecentActivity[]>([]);
  const [bots, setBots] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedBotId, setSelectedBotId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [datePreset, setDatePreset] = useState("");
  const [customDate, setCustomDate] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyConfirm, setCopyConfirm] = useState<string | null>(null);

  // Bot Logs: CLI-style scroll-to-fetch
  const [logsLoadingMore, setLogsLoadingMore] = useState(false);
  const [logsHasMore, setLogsHasMore] = useState(true);
  const logsScrollRef = React.useRef<HTMLDivElement>(null);
  const logsSentinelRef = React.useRef<HTMLDivElement>(null);
  const logsPrevScrollHeightRef = React.useRef<number | null>(null);
  const logsScrolledToBottomRef = React.useRef(false);

  const fetchActivities = useCallback(async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session) return;

    const limit = tab === "logs" ? LOGS_PAGE_SIZE : 200;
    const params = new URLSearchParams({ limit: String(limit) });
    if (selectedBotId) params.set("botId", selectedBotId);

    const res = await fetch(`/api/analytics/activity?${params}`, {
      headers: { Authorization: `Bearer ${session.access_token}` },
    });

    if (res.ok) {
      const data = await res.json();
      if (data.success) {
        if (tab === "logs") {
          const incoming = data.data as RecentActivity[];
          const reversed = [...incoming].reverse();
          setActivities((prev) => {
            if (prev.length === 0) return reversed;
            // Polling: merge new logs at bottom (newer than our newest)
            const newestTs = prev[prev.length - 1]?.created_at;
            const newOnes = reversed.filter((a) => a.created_at > newestTs);
            if (newOnes.length === 0) return prev;
            return [...prev, ...newOnes];
          });
          setLogsHasMore(incoming.length >= limit);
        } else {
          setActivities(data.data);
        }
      }
      if (data.bots) setBots(data.bots);
    }
    setLoading(false);
  }, [supabase, tab, selectedBotId]);

  const fetchOlderLogs = useCallback(async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session || activities.length === 0) return;

    const oldest = activities[0];
    if (!oldest?.created_at) return;

    setLogsLoadingMore(true);
    const params = new URLSearchParams({
      limit: String(LOGS_PAGE_SIZE),
      before: oldest.created_at,
    });
    if (selectedBotId) params.set("botId", selectedBotId);

    const res = await fetch(`/api/analytics/activity?${params}`, {
      headers: { Authorization: `Bearer ${session.access_token}` },
    });

    if (res.ok) {
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        const older = (data.data as RecentActivity[]).reverse();
        if (older.length < LOGS_PAGE_SIZE) setLogsHasMore(false);
        // Preserve scroll position when prepending
        const container = logsScrollRef.current;
        if (container) logsPrevScrollHeightRef.current = container.scrollHeight;
        setActivities((prev) => [...older, ...prev]);
      } else {
        setLogsHasMore(false);
      }
    } else {
      setLogsHasMore(false);
    }
    setLogsLoadingMore(false);
  }, [supabase, activities, selectedBotId]);

  useEffect(() => {
    fetchActivities();
    const interval = setInterval(fetchActivities, 15_000);
    return () => clearInterval(interval);
  }, [fetchActivities]);

  // Reset logs when switching to logs tab or changing bot (fresh fetch)
  useEffect(() => {
    if (tab === "logs") {
      setActivities([]);
      setLoading(true);
    }
  }, [tab, selectedBotId]);

  // Load more logs when user scrolls to top (IntersectionObserver)
  useEffect(() => {
    if (tab !== "logs" || !logsHasMore || logsLoadingMore) return;
    const sentinel = logsSentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) fetchOlderLogs();
      },
      { root: logsScrollRef.current, rootMargin: "100px", threshold: 0 },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [tab, logsHasMore, logsLoadingMore, fetchOlderLogs]);

  // Restore scroll position after prepending older logs
  useEffect(() => {
    const prev = logsPrevScrollHeightRef.current;
    if (prev != null && tab === "logs") {
      logsPrevScrollHeightRef.current = null;
      requestAnimationFrame(() => {
        const container = logsScrollRef.current;
        if (container) {
          const added = container.scrollHeight - prev;
          if (added > 0) container.scrollTop = added;
        }
      });
    }
  }, [tab, activities]);

  // Scroll to bottom on initial logs load (newest visible, CLI-style) — avoid scroll-to-top
  useEffect(() => {
    if (tab === "logs") logsScrolledToBottomRef.current = false;
  }, [tab, selectedBotId]);
  useEffect(() => {
    if (
      tab !== "logs" ||
      loading ||
      activities.length === 0 ||
      logsScrolledToBottomRef.current
    )
      return;
    const container = logsScrollRef.current;
    if (container) {
      // Double rAF ensures DOM is painted before scrolling
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          container.scrollTop = container.scrollHeight;
          logsScrolledToBottomRef.current = true;
        });
      });
    }
  }, [tab, loading, activities.length]);

  const filtered = useMemo(() => {
    return activities.filter(
      (a) =>
        matchesTypeFilter(a.event, typeFilter) &&
        matchesDateFilter(a.created_at, datePreset, customDate || undefined),
    );
  }, [activities, typeFilter, datePreset, customDate]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / ROWS_PER_PAGE));
  const paginated = useMemo(
    () => filtered.slice((page - 1) * ROWS_PER_PAGE, page * ROWS_PER_PAGE),
    [filtered, page],
  );

  useEffect(() => {
    if (page > totalPages) setPage(1);
  }, [page, totalPages]);

  return (
    <div className="px-3 py-4 sm:px-6 sm:py-6 lg:px-8">
      <div className="mx-auto max-w-6xl min-w-0">
        {/* Header */}
        <div className="mb-4 sm:mb-6">
          <h1 className="text-xl sm:text-2xl font-bold text-white">Activity</h1>
          <p className="mt-1 text-xs sm:text-sm text-gray-500">
            {tab === "logs"
              ? "All bot logs (PM2-style)—message receipts, errors, image gen issues, webhook problems. Filter by bot to debug specific bots."
              : "Recent events across all your bots."}
          </p>
        </div>

        {/* Tabs */}
        <div className="mb-4 sm:mb-6 flex flex-col sm:flex-row gap-1 rounded-lg border border-[#2a2a2a] bg-[#1e1e1e] p-1 w-full sm:w-fit">
          <button
            onClick={() => {
              setTab("all");
              setPage(1);
            }}
            className={`rounded-md px-4 py-2.5 sm:py-2 text-sm font-medium transition-colors flex items-center justify-center sm:justify-start ${
              tab === "all"
                ? "bg-[#252525] text-white"
                : "text-gray-400 hover:text-white"
            }`}
          >
            <Activity className="mr-2 shrink-0 h-4 w-4" />
            All Activity
          </button>
          <button
            onClick={() => {
              setTab("logs");
              setPage(1);
            }}
            className={`rounded-md px-4 py-2.5 sm:py-2 text-sm font-medium transition-colors flex items-center justify-center sm:justify-start ${
              tab === "logs"
                ? "bg-[#252525] text-white"
                : "text-gray-400 hover:text-white"
            }`}
          >
            <FileText className="mr-2 shrink-0 h-4 w-4" />
            Bot Logs
          </button>
        </div>

        {/* Filters */}
        <div className="mb-4 sm:mb-6 rounded-xl border border-[#2a2a2a] bg-[#1e1e1e] p-4 sm:p-5">
          <div className="mb-4 flex items-center gap-2">
            <Filter className="h-4 w-4 text-gray-500" />
            <span className="text-sm font-medium text-gray-400">Filters</span>
          </div>
          <div className="flex flex-col sm:flex-row gap-4 sm:items-end flex-wrap">
            {tab === "logs" && (
              <div>
                <label className="mb-1 block text-xs text-gray-500">Bot</label>
                <select
                  value={selectedBotId}
                  onChange={(e) => {
                    setSelectedBotId(e.target.value);
                    setPage(1);
                  }}
                  className="w-full sm:w-48 rounded-lg border border-[#2a2a2a] bg-[#252525] px-3 py-2 text-sm text-white focus:border-teal-500/50 focus:outline-none focus:ring-1 focus:ring-teal-500/50"
                >
                  <option value="">All bots</option>
                  {bots.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="mb-1 block text-xs text-gray-500">Time</label>
              <select
                value={datePreset}
                onChange={(e) => {
                  setDatePreset(e.target.value);
                  if (e.target.value !== "custom") setCustomDate("");
                  setPage(1);
                }}
                className="w-full sm:w-36 rounded-lg border border-[#2a2a2a] bg-[#252525] px-3 py-2 text-sm text-white focus:border-teal-500/50 focus:outline-none focus:ring-1 focus:ring-teal-500/50"
              >
                {DATE_PRESETS.map((p) => (
                  <option key={p.value || "all"} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            {datePreset === "custom" && (
              <div>
                <label className="mb-1 block text-xs text-gray-500">Date</label>
                <input
                  type="date"
                  value={customDate}
                  onChange={(e) => {
                    setCustomDate(e.target.value);
                    setPage(1);
                  }}
                  className="w-full sm:w-36 rounded-lg border border-[#2a2a2a] bg-[#252525] px-3 py-2 text-sm text-white focus:border-teal-500/50 focus:outline-none focus:ring-1 focus:ring-teal-500/50"
                />
              </div>
            )}
            {tab !== "logs" && (
              <div>
                <label className="mb-1 block text-xs text-gray-500">
                  Activity type
                </label>
                <select
                  value={typeFilter}
                  onChange={(e) => {
                    setTypeFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full sm:w-36 rounded-lg border border-[#2a2a2a] bg-[#252525] px-3 py-2 text-sm text-white focus:border-teal-500/50 focus:outline-none focus:ring-1 focus:ring-teal-500/50"
                >
                  {ACTIVITY_TYPES.map((t) => (
                    <option key={t.value || "all"} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        {/* Content */}
        {loading && tab === "logs" ? (
          <div className="rounded-xl border border-[#2a2a2a] bg-[#0d0d0d] overflow-hidden font-mono text-xs sm:text-sm">
            <div className="border-b border-[#2a2a2a] bg-[#1a1a1a] px-3 sm:px-4 py-2">
              <span className="text-green-500">●</span>
              <span className="text-gray-500 text-xs ml-2">Loading logs…</span>
            </div>
            <div className="min-h-[200px] sm:min-h-[280px] max-h-[calc(100vh-320px)] sm:max-h-[calc(100vh-280px)] p-3 sm:p-4 space-y-2">
              {[...Array(15)].map((_, i) => (
                <Skeleton key={i} className="h-5 w-full" />
              ))}
            </div>
          </div>
        ) : loading ? (
          <div className="space-y-3">
            {[...Array(8)].map((_, i) => (
              <div
                key={i}
                className="flex items-start gap-4 rounded-lg p-4 border border-[#2a2a2a]"
              >
                <Skeleton className="h-9 w-9 rounded-lg shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="h-3 w-24" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 sm:py-20 text-center rounded-xl border border-[#2a2a2a] bg-[#1e1e1e] px-4">
            {tab === "logs" ? (
              <FileText className="mx-auto h-12 w-12 text-gray-600" />
            ) : (
              <Activity className="mx-auto h-12 w-12 text-gray-600" />
            )}
            <p className="mt-4 text-gray-400">
              {tab === "logs" ? "No bot logs found" : "No activity found"}
            </p>
            <p className="mt-1 text-sm text-gray-600">
              {activities.length === 0
                ? tab === "logs"
                  ? "Logs will appear here when your bots receive messages and process events."
                  : "Events will appear here as your bots start running."
                : "Try adjusting your filters."}
            </p>
          </div>
        ) : tab === "logs" ? (
          /* Bot Logs: CLI-style terminal — oldest at top, newest at bottom, scroll up to load more */
          <div className="rounded-xl border border-[#2a2a2a] bg-[#0d0d0d] overflow-hidden font-mono text-xs sm:text-sm flex flex-col min-w-0">
            <div className="border-b border-[#2a2a2a] bg-[#1a1a1a] px-3 sm:px-4 py-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 shrink-0 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-green-500 shrink-0">●</span>
                <span className="text-gray-500 text-xs truncate">
                  {selectedBotId
                    ? `pm2 logs ${bots.find((b) => b.id === selectedBotId)?.name || "bot"} —`
                    : "pm2 logs —"}{" "}
                  {filtered.length} lines · scroll up for older
                </span>
              </div>
              <button
                onClick={async () => {
                  // Copy only the current window (last 15 logs = newest visible at bottom)
                  const toCopy = filtered.slice(-LOGS_PAGE_SIZE);
                  const lines = toCopy.map((a) => {
                    const d = new Date(a.created_at);
                    const dateStr = d.toISOString().slice(0, 10);
                    const timeStr = d.toLocaleTimeString("en-US", {
                      hour12: false,
                      hour: "2-digit",
                      minute: "2-digit",
                      second: "2-digit",
                    });
                    const meta =
                      a.metadata && Object.keys(a.metadata).length > 0
                        ? ` ${JSON.stringify(a.metadata)}`
                        : "";
                    return `${dateStr} ${timeStr} | [${a.bot_name}] ${a.event} ${a.message || ""}${meta}`;
                  });
                  const text = lines.join("\n");
                  await navigator.clipboard.writeText(text);
                  setCopied(true);
                  setCopyConfirm(`Copied ${toCopy.length} logs from window`);
                  setTimeout(() => {
                    setCopied(false);
                    setCopyConfirm(null);
                  }, 2500);
                }}
                className="flex items-center gap-1.5 rounded px-2 py-1.5 sm:py-1 text-xs text-gray-400 hover:bg-[#252525] hover:text-white transition-colors shrink-0 self-start sm:self-auto"
                title="Copy current logs visible in window (snapshot)"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <Copy className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="hidden sm:inline">
                  {copyConfirm || (copied ? "Copied" : "Copy current logs")}
                </span>
                <span className="sm:hidden">
                  {copyConfirm || (copied ? "Copied" : "Copy")}
                </span>
              </button>
            </div>
            <div
              ref={logsScrollRef}
              className="overflow-x-auto overflow-y-auto min-h-[200px] sm:min-h-[280px] max-h-[calc(100vh-320px)] sm:max-h-[calc(100vh-280px)] p-3 sm:p-4 flex flex-col"
              style={{ flexDirection: "column" }}
            >
              {/* Sentinel at top: when visible, load older logs */}
              {logsHasMore && (
                <div
                  ref={logsSentinelRef}
                  className="h-1 shrink-0 flex items-center justify-center py-2 sm:py-3"
                >
                  {logsLoadingMore ? (
                    <span className="text-gray-500 text-xs">
                      Loading older logs…
                    </span>
                  ) : (
                    <span className="text-gray-600 text-xs">
                      ↑ Scroll up for more
                    </span>
                  )}
                </div>
              )}
              {filtered.map((activity, index) => {
                const rowKey = `${activity.id}-${activity.created_at}-${index}`;
                const config = getEventDisplay(activity.event);
                const hasMetadata =
                  activity.metadata &&
                  Object.keys(activity.metadata).length > 0;
                const isExpanded = expandedId === rowKey;
                const d = new Date(activity.created_at);
                const dateStr = d.toISOString().slice(0, 10);
                const timeStr = d.toLocaleTimeString("en-US", {
                  hour12: false,
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                });
                return (
                  <div key={rowKey} className="leading-relaxed">
                    <button
                      onClick={() =>
                        hasMetadata && setExpandedId(isExpanded ? null : rowKey)
                      }
                      className={`w-full text-left py-1 sm:py-0.5 px-1 rounded hover:bg-[#1a1a1a] ${hasMetadata ? "cursor-pointer" : "cursor-default"} break-words`}
                    >
                      <span className="text-gray-500 select-none shrink-0">
                        {dateStr} {timeStr}
                      </span>
                      <span className="text-gray-600 mx-1 shrink-0">|</span>
                      <span className="text-amber-400/90 shrink-0">
                        [{activity.bot_name}]
                      </span>
                      <span className={`mx-1 ${config.color} shrink-0`}>
                        {activity.event}
                      </span>
                      <span className="text-gray-400 break-all sm:break-words min-w-0">
                        {activity.message || ""}
                        {hasMetadata && !isExpanded && (
                          <span className="text-gray-600 ml-1">[...]</span>
                        )}
                      </span>
                    </button>
                    {hasMetadata && isExpanded && (
                      <pre className="mt-1 mb-2 ml-2 sm:ml-4 pl-2 sm:pl-4 border-l-2 border-[#2a2a2a] text-[10px] sm:text-xs text-gray-500 overflow-x-auto">
                        {JSON.stringify(activity.metadata, null, 2)}
                      </pre>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <>
            {/* Desktop: Table */}
            <div className="hidden sm:block rounded-xl border border-[#2a2a2a] bg-[#1e1e1e] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#2a2a2a] bg-[#252525]/50">
                      <th className="py-3 px-4 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                        Type
                      </th>
                      <th className="py-3 px-4 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                        Bot
                      </th>
                      <th className="py-3 px-4 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                        Details
                      </th>
                      <th className="py-3 px-4 text-right text-xs font-medium uppercase tracking-wider text-gray-500">
                        Time
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#2a2a2a]">
                    {paginated.map((activity) => {
                      const config = getEventDisplay(activity.event);
                      const Icon = config.icon;
                      return (
                        <tr
                          key={activity.id}
                          className="hover:bg-[#252525]/50 transition-colors"
                        >
                          <td className="py-3 px-4">
                            <div
                              className={`inline-flex items-center gap-2 rounded-lg px-2.5 py-1.5 ${config.bgColor}`}
                            >
                              <Icon className={`h-3.5 w-3.5 ${config.color}`} />
                              <span className={config.color}>
                                {config.label}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-4 font-medium text-white">
                            {activity.bot_name}
                          </td>
                          <td className="py-3 px-4 text-gray-400 max-w-[200px] truncate">
                            {activity.message || "—"}
                          </td>
                          <td className="py-3 px-4 text-right text-xs text-gray-500">
                            {formatDate(activity.created_at)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Mobile: Cards */}
            <div className="sm:hidden space-y-3">
              {paginated.map((activity) => {
                const config = getEventDisplay(activity.event);
                const Icon = config.icon;
                return (
                  <div
                    key={activity.id}
                    className="rounded-lg border border-[#2a2a2a] bg-[#1e1e1e] p-4"
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`rounded-lg p-2.5 shrink-0 ${config.bgColor}`}
                      >
                        <Icon className={`h-4 w-4 ${config.color}`} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-white">
                          {activity.bot_name}
                        </p>
                        <p className={`text-sm ${config.color}`}>
                          {config.label}
                        </p>
                        {activity.message && (
                          <p className="mt-1 text-sm text-gray-400 truncate">
                            {activity.message}
                          </p>
                        )}
                        <p className="mt-1 text-xs text-gray-500">
                          {formatDate(activity.created_at)}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-3 pt-4">
                <p className="text-xs text-gray-500 order-2 sm:order-1">
                  Page {page} of {totalPages}
                  <span className="ml-2 text-gray-600">
                    ({filtered.length} of {activities.length} events)
                  </span>
                </p>
                <div className="flex items-center gap-2 order-1 sm:order-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="h-8 px-2"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Previous
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="h-8 px-2"
                  >
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
