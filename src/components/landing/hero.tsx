import Link from "next/link";
import { Button } from "@/components/ui/button";

/**
 * Hero section — the first thing visitors see.
 * Clear headline, subheadline, and CTA button.
 */
export function Hero() {
  return (
    <section className="relative overflow-hidden px-4 py-24 sm:py-32 md:py-40">
      {/* Subtle gradient background glow */}
      <div
        className="pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/4"
        aria-hidden="true"
      >
        <div className="h-[400px] w-[600px] rounded-full bg-teal-500/10 blur-[120px]" />
      </div>

      <div className="relative mx-auto max-w-3xl text-center">
        <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#2a2a2a] bg-[#1e1e1e] px-4 py-1.5 text-sm text-gray-400">
          <span className="h-2 w-2 rounded-full bg-teal-400 animate-pulse" />
          Now in Beta
        </div>

        <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl md:text-6xl">
          Deploy Your AI Telegram Bot{" "}
          <span className="text-teal-400">in 60 Seconds</span>
        </h1>

        <p className="mx-auto mt-6 max-w-xl text-lg text-gray-400 leading-relaxed">
          No servers. No SSH. No DevOps. Just paste your bot token, configure a
          personality, and go live.
        </p>

        <div className="mt-10 flex flex-col items-center gap-4 sm:flex-row sm:justify-center">
          <Link href="/signup">
            <Button size="lg" className="text-base">
              Get Started Free
            </Button>
          </Link>
          <Link
            href="#how-it-works"
            className="text-sm text-gray-400 hover:text-white transition-colors"
          >
            See how it works &darr;
          </Link>
        </div>
      </div>
    </section>
  );
}
