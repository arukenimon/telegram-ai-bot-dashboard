"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Final call-to-action section with animated gradient background.
 * Mobile: reduced padding, scaled font sizes, contained gradient blobs.
 */
export function CTA() {
  return (
    <section className="relative px-4 py-16 sm:px-6 sm:py-24 md:py-28">
      {/* Gradient glow behind CTA — contained for mobile */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <div className="h-[180px] w-[280px] sm:h-[250px] sm:w-[400px] md:h-[300px] md:w-[500px] rounded-full bg-gradient-to-br from-teal-500/10 via-cyan-500/8 to-violet-500/10 blur-[60px] sm:blur-[80px] md:blur-[100px]" />
        </div>
      </div>

      {/* Divider line */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-teal-500/20 to-transparent" />

      <motion.div
        initial={{ opacity: 0, y: 30 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, margin: "-80px" }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] as const }}
        className="relative mx-auto max-w-2xl text-center"
      >
        <h2 className="text-2xl font-bold text-white sm:text-3xl md:text-4xl">
          Ready to Launch Your{" "}
          <span className="gradient-text">AI Bot</span>?
        </h2>
        <p className="mt-3 text-base text-gray-400 sm:mt-4 sm:text-lg">
          Join the beta and deploy your first Telegram bot in under a minute.
          It&apos;s free to get started.
        </p>
        <motion.div
          className="mt-6 sm:mt-8"
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.2, duration: 0.5 }}
        >
          <Link href="/signup" className="inline-block">
            <Button
              size="lg"
              className="group relative overflow-hidden text-sm sm:text-base"
            >
              <span className="relative z-10 inline-flex items-center gap-2">
                Get Started Free
                <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
              </span>
              <span className="absolute inset-0 bg-gradient-to-r from-teal-400 to-cyan-400 opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
            </Button>
          </Link>
        </motion.div>
      </motion.div>
    </section>
  );
}
