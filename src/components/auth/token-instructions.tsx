"use client";

import { useState, useEffect } from "react";

interface TokenInstructionsProps {
  /** Called when the user toggles the instructions open/closed */
  onToggle?: (expanded: boolean) => void;
}

/**
 * Collapsible instruction card explaining how to get a Telegram bot token.
 * Text instructions only — the demo video is rendered externally via onToggle.
 */
export function TokenInstructions({ onToggle }: TokenInstructionsProps) {
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    onToggle?.(expanded);
  }, [expanded, onToggle]);

  return (
    <div className="rounded-lg border border-[#2a2a2a] bg-[#161616] overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center justify-between px-4 py-3 text-left text-sm cursor-pointer hover:bg-[#1a1a1a] transition-colors"
      >
        <span className="font-medium text-gray-300">
          How to get your bot token
        </span>
        <svg
          className={`h-4 w-4 text-gray-500 transition-transform duration-200 shrink-0 ml-2 ${
            expanded ? "rotate-180" : ""
          }`}
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </button>

      {expanded && (
        <div className="border-t border-[#2a2a2a] px-4 py-3 text-sm text-gray-400 space-y-2">
          <ol className="list-decimal list-inside space-y-1.5">
            <li>
              Open Telegram and search for{" "}
              <a
                href="https://t.me/BotFather"
                target="_blank"
                rel="noopener noreferrer"
                className="text-teal-400 hover:underline"
              >
                @BotFather
              </a>
            </li>
            <li>
              Start a chat and type{" "}
              <code className="text-white bg-[#1e1e1e] px-1 rounded">
                /newbot
              </code>
            </li>
            <li>Follow the prompts to name your bot and choose a username</li>
            <li>
              BotFather will send you a message containing your{" "}
              <strong className="text-white">bot token</strong>
            </li>
            <li>
              Copy the entire token (it looks like{" "}
              <code className="text-teal-400 bg-[#1e1e1e] px-1 rounded text-xs">
                123456789:ABCdefGHIjklMNOpqrsTUVwxyz
              </code>
              )
            </li>
            <li>Paste it in the field below</li>
          </ol>
        </div>
      )}
    </div>
  );
}
