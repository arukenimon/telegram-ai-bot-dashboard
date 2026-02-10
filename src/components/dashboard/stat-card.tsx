import { cn } from "@/utils";
import { Info } from "lucide-react";
import type { LucideIcon } from "lucide-react";

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: LucideIcon;
  trend?: {
    value: number;
    label: string;
  };
  /** Tooltip text shown on hover next to the title */
  tooltip?: string;
  color?: "teal" | "blue" | "purple" | "amber" | "green" | "red";
}

const colorMap = {
  teal: {
    icon: "text-teal-400",
    bg: "bg-teal-500/10",
    trend: "text-teal-400",
  },
  blue: {
    icon: "text-blue-400",
    bg: "bg-blue-500/10",
    trend: "text-blue-400",
  },
  purple: {
    icon: "text-purple-400",
    bg: "bg-purple-500/10",
    trend: "text-purple-400",
  },
  amber: {
    icon: "text-amber-400",
    bg: "bg-amber-500/10",
    trend: "text-amber-400",
  },
  green: {
    icon: "text-green-400",
    bg: "bg-green-500/10",
    trend: "text-green-400",
  },
  red: {
    icon: "text-red-400",
    bg: "bg-red-500/10",
    trend: "text-red-400",
  },
};

/**
 * Dashboard statistics card with icon, value, optional trend indicator,
 * and an optional info tooltip on hover.
 */
export function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  tooltip,
  color = "teal",
}: StatCardProps) {
  const colors = colorMap[color];

  return (
    <div className="rounded-xl border border-[#2a2a2a] bg-[#1e1e1e] p-5 transition-colors hover:border-[#333]">
      <div className="flex items-start justify-between">
        <div className="space-y-2">
          <div className="flex items-center gap-1.5">
            <p className="text-xs font-medium uppercase tracking-wider text-gray-500">
              {title}
            </p>
            {tooltip && (
              <div className="group relative">
                <Info className="h-3 w-3 text-gray-600 cursor-help" />
                <div className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-52 rounded-lg bg-[#333] px-2.5 py-2 text-[10px] leading-relaxed text-gray-300 opacity-0 transition-opacity group-hover:opacity-100 z-50 shadow-lg">
                  {tooltip}
                </div>
              </div>
            )}
          </div>
          <p className="text-2xl font-bold text-white">{value}</p>
          {subtitle && (
            <p className="text-xs text-gray-500">{subtitle}</p>
          )}
        </div>
        <div className={cn("rounded-lg p-2.5", colors.bg)}>
          <Icon className={cn("h-5 w-5", colors.icon)} />
        </div>
      </div>
      {trend && (
        <div className="mt-3 flex items-center gap-1 text-xs">
          <span className={colors.trend}>
            {trend.value >= 0 ? "+" : ""}
            {trend.value}
          </span>
          <span className="text-gray-500">{trend.label}</span>
        </div>
      )}
    </div>
  );
}
