import { cn } from "@/utils";
import type { BotStatus } from "@/types";
import { getStatusConfig } from "@/utils";

interface BadgeProps {
  status: BotStatus;
}

/**
 * Displays a bot status badge with color coding and optional pulse animation.
 */
export function Badge({ status }: BadgeProps) {
  const config = getStatusConfig(status);

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1",
        "text-xs font-medium uppercase tracking-wider",
        "bg-[#1a1a1a] border border-[#2a2a2a]",
        config.color
      )}
    >
      <span
        className={cn(
          "h-2 w-2 rounded-full",
          config.bgColor,
          config.pulse && "animate-pulse"
        )}
      />
      {config.label}
    </span>
  );
}
