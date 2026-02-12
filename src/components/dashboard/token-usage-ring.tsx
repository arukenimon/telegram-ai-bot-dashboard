"use client";

import { Zap } from "lucide-react";

interface TokenUsageRingProps {
  inputTokens: number;
  outputTokens: number;
  /** When false, shows a "no data" empty state instead of misleading zeros */
  hasData?: boolean;
}

/**
 * Donut chart showing the split between input and output tokens.
 * Shows an empty state when no token data is available.
 */
export function TokenUsageRing({
  inputTokens,
  outputTokens,
  hasData = true,
}: TokenUsageRingProps) {
  const total = inputTokens + outputTokens;
  const showChart = hasData && total > 0;

  const inputPct = showChart ? (inputTokens / total) * 100 : 50;
  const outputPct = showChart ? (outputTokens / total) * 100 : 50;

  // SVG donut chart
  const radius = 45;
  const circumference = 2 * Math.PI * radius;
  const inputDash = (inputPct / 100) * circumference;
  const outputDash = (outputPct / 100) * circumference;

  function formatTokens(n: number): string {
    if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
    return n.toString();
  }

  return (
    <div className="rounded-xl border border-[#2a2a2a] bg-[#1e1e1e] p-5 h-full flex flex-col min-h-[240px]">
      <h3 className="mb-4 text-sm font-medium text-white shrink-0">Token Usage</h3>

      {showChart ? (
        /* ── Normal state: donut chart with legend ── */
        <div className="flex items-center gap-6 flex-1 min-h-0">
          {/* Donut chart */}
          <div className="relative h-28 w-28 shrink-0">
            <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
              {/* Input tokens arc */}
              <circle
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke="rgb(45 212 191 / 0.6)"
                strokeWidth="8"
                strokeDasharray={`${inputDash} ${circumference}`}
                strokeLinecap="round"
              />
              {/* Output tokens arc */}
              <circle
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke="rgb(168 85 247 / 0.6)"
                strokeWidth="8"
                strokeDasharray={`${outputDash} ${circumference}`}
                strokeDashoffset={-inputDash}
                strokeLinecap="round"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-lg font-bold text-white">
                {formatTokens(total)}
              </span>
              <span className="text-[10px] text-gray-500">total</span>
            </div>
          </div>

          {/* Legend */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="h-2.5 w-2.5 rounded-full bg-teal-400/60" />
              <div>
                <p className="text-xs text-gray-400">Input</p>
                <p className="text-sm font-medium text-white">
                  {formatTokens(inputTokens)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-2.5 w-2.5 rounded-full bg-purple-400/60" />
              <div>
                <p className="text-xs text-gray-400">Output</p>
                <p className="text-sm font-medium text-white">
                  {formatTokens(outputTokens)}
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* ── Empty state: no token data available ── */
        <div className="flex flex-col items-center justify-center py-4 flex-1 min-h-0">
          <div className="relative h-28 w-28 mb-3">
            <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
              {/* Empty ring */}
              <circle
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke="rgb(42 42 42)"
                strokeWidth="8"
                strokeDasharray={`${circumference} ${circumference}`}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <Zap className="h-5 w-5 text-gray-600 mb-1" />
              <span className="text-xs text-gray-500">N/A</span>
            </div>
          </div>
          <p className="text-xs text-gray-500 text-center max-w-[180px]">
            Token usage data is not being tracked yet
          </p>
        </div>
      )}
    </div>
  );
}
