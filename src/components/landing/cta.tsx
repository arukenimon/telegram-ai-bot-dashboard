import Link from "next/link";
import { Button } from "@/components/ui/button";

/**
 * Final call-to-action section at the bottom of the landing page.
 */
export function CTA() {
  return (
    <section className="px-4 py-24">
      <div className="mx-auto max-w-2xl text-center">
        <h2 className="text-3xl font-bold text-white sm:text-4xl">
          Ready to Launch Your AI Bot?
        </h2>
        <p className="mt-4 text-lg text-gray-400">
          Join the beta and deploy your first Telegram bot in under a minute.
          It&apos;s free to get started.
        </p>
        <div className="mt-8">
          <Link href="/signup">
            <Button size="lg" className="text-base">
              Get Started Free
            </Button>
          </Link>
        </div>
      </div>
    </section>
  );
}
