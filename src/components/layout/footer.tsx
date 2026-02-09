import { PawPrint } from "lucide-react";

/**
 * Simple footer component for all pages.
 * Mobile: centered, stacked layout with smaller text.
 */
export function Footer() {
  return (
    <footer className="border-t border-[#2a2a2a] py-6 sm:py-8">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col items-center justify-between gap-3 sm:flex-row sm:gap-4">
          <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-gray-500 sm:text-sm">
            <div className="flex items-center gap-1.5">
              <PawPrint className="h-3.5 w-3.5 text-teal-400/60 sm:h-4 sm:w-4" />
              <span>
                Open<span className="text-teal-400/60">Claw</span>
              </span>
            </div>
            <span className="hidden sm:inline mx-1">·</span>
            <span>AI-Powered Telegram Bots</span>
          </div>
          <p className="text-[11px] text-gray-600 sm:text-xs">
            &copy; {new Date().getFullYear()} OpenClaw. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
