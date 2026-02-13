"use client";

import type { Bot } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { formatDate, truncate } from "@/utils";
import { getModelDisplayName } from "@/lib/ai-models";
import { ArrowRight } from "lucide-react";
import Link from "next/link";

interface BotCardProps {
  bot: Bot;
}

/**
 * A single bot card in the dashboard grid.
 * Shows status, name, personality preview. Click to go to bot details for full controls.
 */
export function BotCard({ bot }: BotCardProps) {
  return (
    <Link href={`/dashboard/bots/${bot.id}`} className="block">
      <Card hover className="group">
        <div className="flex flex-col gap-3">
          {/* Row 1: Status + Name */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Badge status={bot.status} />
              <p className="font-semibold text-white truncate group-hover:text-teal-400 transition-colors">
                {bot.name}
              </p>
            </div>
            <span className="inline-flex items-center justify-center h-9 w-9 shrink-0 rounded-lg bg-[#252525] text-gray-400 group-hover:bg-teal-500/20 group-hover:text-teal-400 transition-colors">
              <ArrowRight className="h-4 w-4" />
            </span>
          </div>

          {/* Row 2: Description */}
          <p className="text-sm text-gray-500 line-clamp-2">
            {truncate(bot.bot_config?.systemPrompt || "No personality set", 80)}
          </p>

          {/* Row 3: Meta info - distributed in columns */}
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500">
            {bot.ai_model && (
              <span className="text-teal-400/90">
                {getModelDisplayName(bot.ai_model)}
              </span>
            )}
            {bot.telegram_bot_username && (
              <span>@{bot.telegram_bot_username}</span>
            )}
            <span>Created {formatDate(bot.created_at)}</span>
          </div>
        </div>
      </Card>
    </Link>
  );
}
