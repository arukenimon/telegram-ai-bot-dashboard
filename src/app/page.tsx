import { Hero } from "@/components/landing/hero";
import { HowItWorks } from "@/components/landing/how-it-works";
import { Features } from "@/components/landing/features";
import { CTA } from "@/components/landing/cta";

/**
 * Landing / marketing page — the public face of OpenClaw.
 * Server Component by default — no interactivity needed here.
 */
export default function HomePage() {
  return (
    <>
      <Hero />
      <HowItWorks />
      <Features />
      <CTA />
    </>
  );
}
