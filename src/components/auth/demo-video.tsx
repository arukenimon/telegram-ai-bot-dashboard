"use client";

/**
 * Portrait-oriented demo video panel for "How to get your bot token".
 * Designed to sit beside a form on desktop and below on mobile.
 * Animates in/out with a smooth transition.
 */
export function DemoVideo({ visible }: { visible: boolean }) {
  if (!visible) return null;

  return (
    <div className="w-full lg:w-auto animate-in fade-in slide-in-from-right-4 duration-300">
      <div className="rounded-xl border border-[#2a2a2a] bg-[#111] p-4">
        <p className="mb-3 text-xs font-medium uppercase tracking-wider text-gray-500">
          Demo — Getting your bot token
        </p>
        <div className="relative mx-auto w-full max-w-[260px] overflow-hidden rounded-lg border border-[#2a2a2a] bg-black">
          {/* 9:16 portrait aspect ratio */}
          <div className="relative w-full" style={{ aspectRatio: "9/16" }}>
            <video
              src="/demo-vid.mp4"
              controls
              playsInline
              preload="metadata"
              className="absolute inset-0 h-full w-full object-contain"
            >
              Your browser does not support the video tag.
            </video>
          </div>
        </div>
        <p className="mt-3 text-center text-xs text-gray-600">
          Toggle &quot;How to get your bot token&quot; to hide
        </p>
      </div>
    </div>
  );
}
