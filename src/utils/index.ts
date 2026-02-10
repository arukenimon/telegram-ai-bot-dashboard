import type { BotStatus } from "@/types";

/**
 * Merges class names conditionally — a minimal alternative to clsx/cn.
 * Filters out falsy values and joins the rest.
 */
export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}

/**
 * Validates a Telegram bot token format.
 * Expected format: 123456789:ABCdefGHIjklMNOpqrsTUVwxyz (digits:alphanumeric+dash+underscore)
 */
export function isValidTelegramToken(token: string): boolean {
  return /^\d+:[A-Za-z0-9_-]{35}$/.test(token);
}

/**
 * Strips HTML tags from a string to sanitize user input.
 */
export function stripHtml(text: string): string {
  return text.replace(/<[^>]*>/g, "");
}

/**
 * Truncates a string to a maximum length, adding ellipsis if needed.
 */
export function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength).trimEnd() + "…";
}

/**
 * Formats an ISO date string into a human-readable relative or absolute date.
 */
export function formatDate(isoString: string): string {
  const date = new Date(isoString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60_000);
  const diffHours = Math.floor(diffMs / 3_600_000);
  const diffDays = Math.floor(diffMs / 86_400_000);

  if (diffMins < 1) return "just now";
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;

  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
  });
}

/**
 * Returns the status display configuration for a bot status.
 */
export function getStatusConfig(status: BotStatus): {
  color: string;
  bgColor: string;
  label: string;
  pulse: boolean;
} {
  const configs: Record<
    BotStatus,
    { color: string; bgColor: string; label: string; pulse: boolean }
  > = {
    running: {
      color: "text-green-400",
      bgColor: "bg-green-500",
      label: "Running",
      pulse: true,
    },
    stopped: {
      color: "text-gray-400",
      bgColor: "bg-gray-500",
      label: "Stopped",
      pulse: false,
    },
    error: {
      color: "text-red-400",
      bgColor: "bg-red-500",
      label: "Error",
      pulse: false,
    },
    deleted: {
      color: "text-gray-600",
      bgColor: "bg-gray-700",
      label: "Deleted",
      pulse: false,
    },
  };

  return configs[status] ?? configs.error;
}

/**
 * Sanitizes a personality prompt: strips HTML and enforces max length.
 */
export function sanitizePersonality(prompt: string): string {
  const stripped = stripHtml(prompt).trim();
  return stripped.slice(0, 2000);
}

/**
 * Formats a number with K/M abbreviations for compact display.
 */
export function formatNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString();
}
