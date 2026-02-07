/**
 * Simple footer component for all pages.
 */
export function Footer() {
  return (
    <footer className="border-t border-[#2a2a2a] py-8">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <span className="text-lg">🐾</span>
            <span>
              Open<span className="text-teal-400/60">Claw</span>
            </span>
            <span className="mx-2">·</span>
            <span>AI-Powered Telegram Bots</span>
          </div>
          <p className="text-xs text-gray-600">
            &copy; {new Date().getFullYear()} OpenClaw. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
