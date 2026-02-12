"use client";

import { useEffect, useState, useCallback } from "react";
import { createClient } from "@/lib/supabase-browser";
import type { RecentActivity } from "@/types";
import { formatDate } from "@/utils";
import { Skeleton } from "@/components/ui/skeleton";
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
  type LucideIcon,
} from "lucide-react";

/**
 * Maps any event_type string to a display config.
 * Handles exact matches first, then partial matches, then a sensible default.
 */
function getEventDisplay(eventType: string): {
  icon: LucideIcon;
  color: string;
  bgColor: string;
  label: string;
} {
  const normalized = eventType.toLowerCase().replace(/[_-]/g, " ");

  if (normalized.includes("message") || normalized.includes("handled") || normalized.includes("chat")) {
    return { icon: MessageSquare, color: "text-blue-400", bgColor: "bg-blue-500/10", label: "Message" };
  }
  if (normalized.includes("start") || normalized.includes("launch") || normalized.includes("connect")) {
    return { icon: Play, color: "text-green-400", bgColor: "bg-green-500/10", label: "Started" };
  }
  if (normalized.includes("stop") || normalized.includes("shutdown") || normalized.includes("disconnect")) {
    return { icon: Square, color: "text-amber-400", bgColor: "bg-amber-500/10", label: "Stopped" };
  }
  if (normalized.includes("restart") || normalized.includes("reload")) {
    return { icon: RefreshCw, color: "text-blue-400", bgColor: "bg-blue-500/10", label: "Restarted" };
  }
  if (normalized.includes("error") || normalized.includes("fail") || normalized.includes("crash")) {
    return { icon: AlertTriangle, color: "text-red-400", bgColor: "bg-red-500/10", label: "Error" };
  }
  if (normalized.includes("health") || normalized.includes("ping") || normalized.includes("check")) {
    return { icon: HeartPulse, color: "text-purple-400", bgColor: "bg-purple-500/10", label: "Health Check" };
  }
  if (normalized.includes("token") || normalized.includes("usage")) {
    return { icon: Zap, color: "text-amber-400", bgColor: "bg-amber-500/10", label: "Usage" };
  }
  if (normalized.includes("config") || normalized.includes("update") || normalized.includes("setting")) {
    return { icon: Settings, color: "text-gray-400", bgColor: "bg-gray-500/10", label: "Config" };
  }

  // Default — show as a generic bot event, NOT as error
  return { icon: Bot, color: "text-teal-400", bgColor: "bg-teal-500/10", label: humanizeEventType(eventType) };
}

function humanizeEventType(eventType: string): string {
  return eventType
    .replace(/[_-]/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Activity page — full activity log for all user's bots.
 */
export default function ActivityPage() {
  const supabase = createClient();
  const [activities, setActivities] = useState<RecentActivity[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchActivities = useCallback(async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session) return;

    const res = await fetch("/api/analytics/activity?limit=50", {
      headers: {
        Authorization: `Bearer ${session.access_token}`,
      },
    });

    if (res.ok) {
      const data = await res.json();
      if (data.success) setActivities(data.data);
    }

    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    fetchActivities();
    const interval = setInterval(fetchActivities, 15_000);
    return () => clearInterval(interval);
  }, [fetchActivities]);

  // Group activities by date
  const groupedActivities = activities.reduce(
    (groups, activity) => {
      const date = new Date(activity.created_at).toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
      });
      if (!groups[date]) groups[date] = [];
      groups[date].push(activity);
      return groups;
    },
    {} as Record<string, RecentActivity[]>
  );

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-white">Activity</h1>
          <p className="mt-1 text-sm text-gray-500">
            Recent events across all your bots.
          </p>
        </div>

        {loading ? (
          <div className="space-y-4">
            {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <div key={i} className="flex items-start gap-4">
                <Skeleton className="h-9 w-9 rounded-lg" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="h-3 w-24" />
                </div>
              </div>
            ))}
          </div>
        ) : activities.length === 0 ? (
          <div className="py-20 text-center">
            <Activity className="mx-auto h-12 w-12 text-gray-600" />
            <p className="mt-4 text-gray-400">No activity yet</p>
            <p className="mt-1 text-sm text-gray-600">
              Events will appear here as your bots start running.
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            {Object.entries(groupedActivities).map(([date, items]) => (
              <div key={date}>
                <h3 className="mb-4 text-xs font-medium uppercase tracking-wider text-gray-500">
                  {date}
                </h3>
                <div className="space-y-1">
                  {items.map((activity) => {
                    const config = getEventDisplay(activity.event);
                    const Icon = config.icon;

                    return (
                      <div
                        key={activity.id}
                        className="flex items-start gap-4 rounded-lg px-3 py-3 transition-colors hover:bg-[#1e1e1e]"
                      >
                        <div className={`rounded-lg p-2.5 ${config.bgColor}`}>
                          <Icon className={`h-4 w-4 ${config.color}`} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <Bot className="h-3.5 w-3.5 text-gray-500" />
                            <span className="text-sm font-medium text-white">
                              {activity.bot_name}
                            </span>
                            <span className={`text-sm ${config.color}`}>
                              {config.label}
                            </span>
                          </div>
                          {activity.message && (
                            <p className="mt-1 text-sm text-gray-400">
                              {activity.message}
                            </p>
                          )}
                          <p className="mt-1 text-xs text-gray-600">
                            {formatDate(activity.created_at)}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
