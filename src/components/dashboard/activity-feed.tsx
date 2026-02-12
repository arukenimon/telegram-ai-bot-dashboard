"use client";

import { formatDate } from "@/utils";
import type { RecentActivity } from "@/types";
import {
  Play,
  Square,
  RefreshCw,
  AlertTriangle,
  HeartPulse,
  MessageSquare,
  Bot,
  Zap,
  Settings,
  type LucideIcon,
} from "lucide-react";

interface ActivityFeedProps {
  activities: RecentActivity[];
  loading?: boolean;
}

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

  // Exact / keyword matching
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

/** Turns "message_handled" / "bot_started" into "Message Handled" / "Bot Started" */
function humanizeEventType(eventType: string): string {
  return eventType
    .replace(/[_-]/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Activity feed showing recent bot events.
 */
export function ActivityFeed({ activities, loading }: ActivityFeedProps) {
  if (loading) {
    return (
      <div className="rounded-xl border border-[#2a2a2a] bg-[#1e1e1e] p-5 flex flex-col min-h-[280px] h-full">
        <h3 className="mb-4 text-sm font-medium text-white shrink-0">Recent Activity</h3>
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="flex items-start gap-3">
              <div className="h-8 w-8 animate-pulse rounded-lg bg-[#252525]" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3.5 w-32 animate-pulse rounded bg-[#252525]" />
                <div className="h-3 w-20 animate-pulse rounded bg-[#252525]" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[#2a2a2a] bg-[#1e1e1e] p-5 flex flex-col min-h-[280px] h-full">
      <h3 className="mb-4 text-sm font-medium text-white shrink-0">Recent Activity</h3>

      {activities.length === 0 ? (
        <div className="py-8 text-center">
          <Bot className="mx-auto h-8 w-8 text-gray-600" />
          <p className="mt-2 text-sm text-gray-500">No activity yet</p>
          <p className="text-xs text-gray-600">
            Events will appear here as your bots run.
          </p>
        </div>
      ) : (
        <div className="space-y-3 max-h-[320px] overflow-y-auto pr-1 flex-1 min-h-0">
          {activities.map((activity) => {
            const config = getEventDisplay(activity.event);
            const Icon = config.icon;

            return (
              <div key={activity.id} className="flex items-start gap-3">
                <div className={`rounded-lg p-2 ${config.bgColor}`}>
                  <Icon className={`h-3.5 w-3.5 ${config.color}`} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm text-gray-300">
                    <span className="font-medium text-white">
                      {activity.bot_name}
                    </span>{" "}
                    <span className={config.color}>
                      {config.label}
                    </span>
                  </p>
                  {activity.message && (
                    <p className="mt-0.5 truncate text-xs text-gray-500">
                      {activity.message}
                    </p>
                  )}
                  <p className="mt-0.5 text-xs text-gray-600">
                    {formatDate(activity.created_at)}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
