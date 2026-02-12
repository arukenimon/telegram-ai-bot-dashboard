"use client";

import { useState } from "react";
import type { Bot, BotAction } from "@/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { BotConfigForm } from "./bot-config-form";
import { formatDate, truncate } from "@/utils";
import { getModelDisplayName } from "@/lib/ai-models";
import Link from "next/link";

interface BotCardProps {
  bot: Bot;
  onAction: (botId: string, action: BotAction) => Promise<void>;
  actionLoading: string | null;
}

/**
 * A single bot card in the dashboard grid.
 * Shows status, name, personality preview, and action buttons.
 */
export function BotCard({ bot, onAction, actionLoading }: BotCardProps) {
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [editOpen, setEditOpen] = useState(false);

  const isLoading = (action: string) =>
    actionLoading === `${bot.id}-${action}`;

  return (
    <>
      <Card hover>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          {/* Bot Info */}
          <div className="flex items-start gap-3">
            <div className="mt-1">
              <Badge status={bot.status} />
            </div>
            <div className="min-w-0 flex-1">
              <Link href={`/dashboard/bots/${bot.id}`} className="font-semibold text-white">
                {bot.name}
              </Link>
              <p className="mt-0.5 text-sm text-gray-500">
                {truncate(bot.bot_config?.systemPrompt || "No personality set", 60)}
              </p>
              {bot.ai_model && (
                <p className="mt-1 text-xs text-teal-400/90">
                  AI: {getModelDisplayName(bot.ai_model)}
                </p>
              )}
              {bot.telegram_bot_username && (
                <p className="mt-1 text-xs text-gray-600">
                  @{bot.telegram_bot_username}
                </p>
              )}
              <p className="mt-1 text-xs text-gray-600">
                Created {formatDate(bot.created_at)}
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            {bot.status === "stopped" && (
              <Button
                size="sm"
                variant="secondary"
                loading={isLoading("start")}
                onClick={() => onAction(bot.id, "start")}
                className="text-green-400"
              >
                Start
              </Button>
            )}

            {bot.status === "running" && (
              <Button
                size="sm"
                variant="secondary"
                loading={isLoading("stop")}
                onClick={() => onAction(bot.id, "stop")}
                className="text-amber-400"
              >
                Stop
              </Button>
            )}

            {(bot.status === "running" || bot.status === "error") && (
              <Button
                size="sm"
                variant="secondary"
                loading={isLoading("restart")}
                onClick={() => onAction(bot.id, "restart")}
              >
                Restart
              </Button>
            )}

            <Button
              size="sm"
              variant="ghost"
              onClick={() => setEditOpen(true)}
            >
              Edit
            </Button>

            <Button
              size="sm"
              variant="danger"
              onClick={() => setDeleteConfirm(true)}
            >
              Delete
            </Button>
          </div>
        </div>
      </Card>

      {/* Delete Confirmation Modal */}
      <Modal
        open={deleteConfirm}
        onClose={() => setDeleteConfirm(false)}
        title="Delete Bot"
      >
        <p className="text-sm text-gray-400">
          Are you sure you want to permanently delete{" "}
          <strong className="text-white">{bot.name}</strong>? This action
          cannot be undone and the bot will stop responding on Telegram.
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
            loading={isLoading("delete")}
            onClick={async () => {
              await onAction(bot.id, "delete");
              setDeleteConfirm(false);
            }}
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
    </>
  );
}
