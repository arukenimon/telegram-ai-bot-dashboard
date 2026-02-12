"use client";

import { useMemo } from "react";
import type { UsageTrend } from "@/types";

interface UsageChartProps {
  data: UsageTrend[];
  metric: "messages" | "tokens" | "users";
  height?: number;
}

/**
 * Lightweight bar chart for usage trends.
 * Pure CSS — no external charting library needed.
 */
export function UsageChart({ data, metric, height = 160 }: UsageChartProps) {
  const chartData = useMemo(() => {
    // Take last 14 days for display
    const recent = data.slice(-14);

    const values = recent.map((d) => {
      switch (metric) {
        case "messages":
          return d.messages;
        case "tokens":
          return d.inputTokens + d.outputTokens;
        case "users":
          return d.uniqueUsers;
      }
    });

    const maxValue = Math.max(...values, 1);

    return recent.map((d, i) => ({
      date: d.date,
      value: values[i],
      percentage: (values[i] / maxValue) * 100,
      label: new Date(d.date + "T00:00:00").toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      }),
    }));
  }, [data, metric]);

  const metricLabel =
    metric === "messages"
      ? "Messages"
      : metric === "tokens"
        ? "Tokens"
        : "Users";

  const totalValue = chartData.reduce((s, d) => s + d.value, 0);

  return (
    <div className="rounded-xl border border-[#2a2a2a] bg-[#1e1e1e] p-5 h-full flex flex-col min-h-[240px]">
      <div className="mb-4 flex items-center justify-between shrink-0">
        <div>
          <h3 className="text-sm font-medium text-white">{metricLabel} (14d)</h3>
          <p className="mt-0.5 text-xs text-gray-500">
            Total: {totalValue.toLocaleString()}
          </p>
        </div>
      </div>

      {/* Chart */}
      <div
        className="flex items-end gap-1 shrink-0"
        style={{ height: `${height}px` }}
      >
        {chartData.map((bar, i) => (
          <div
            key={bar.date}
            className="group relative flex flex-1 flex-col items-center"
            style={{ height: "100%" }}
          >
            {/* Tooltip */}
            <div className="pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-[#2a2a2a] px-2 py-1 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100 z-10">
              {bar.value.toLocaleString()} {metricLabel.toLowerCase()}
              <br />
              <span className="text-gray-400">{bar.label}</span>
            </div>

            {/* Bar */}
            <div className="flex w-full flex-1 items-end">
              <div
                className="w-full rounded-t-sm bg-teal-500/30 transition-all duration-300 group-hover:bg-teal-500/50"
                style={{
                  height: `${Math.max(bar.percentage, 2)}%`,
                }}
              />
            </div>

            {/* Date label (show every other) */}
            {(i === 0 || i === chartData.length - 1 || i % 3 === 0) && (
              <span className="mt-1.5 text-[10px] text-gray-600">
                {bar.label.split(" ")[1]}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
