"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowDown, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";

const fadeUp = {
  hidden: { opacity: 0, y: 30 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: {
      delay: i * 0.15,
      duration: 0.6,
      ease: [0.22, 1, 0.36, 1] as const,
    },
  }),
};

/**
 * Hero section — animated intro with gradient accents and staggered reveal.
 * Fully responsive: reduced padding, scaled fonts and blobs on mobile.
 */
export function Hero() {
  return (
    <section className="relative overflow-hidden px-4 py-16 sm:px-6 sm:py-28 md:py-36 lg:py-44">
      {/* Gradient mesh background — clamped to viewport on mobile */}
      <div
        className="pointer-events-none absolute inset-0 overflow-hidden"
        aria-hidden="true"
      >
        <div className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/4">
          <div className="h-[250px] w-[350px] sm:h-[400px] sm:w-[550px] md:h-[500px] md:w-[700px] rounded-full bg-gradient-to-br from-teal-500/15 via-cyan-500/10 to-violet-500/10 blur-[80px] sm:blur-[120px]" />
        </div>
        <div className="absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/4 sm:translate-x-0">
          <div className="h-[150px] w-[150px] sm:h-[250px] sm:w-[250px] md:h-[300px] md:w-[300px] rounded-full bg-violet-500/8 blur-[60px] sm:blur-[100px]" />
        </div>
        <div className="absolute left-0 bottom-0 -translate-x-1/4 sm:translate-x-0">
          <div className="h-[120px] w-[200px] sm:h-[180px] sm:w-[350px] md:h-[200px] md:w-[400px] rounded-full bg-teal-500/6 blur-[60px] sm:blur-[80px]" />
        </div>
      </div>

      <div className="relative mx-auto max-w-3xl text-center">
        {/* Badge */}
        <motion.div
          variants={fadeUp}
          initial="hidden"
          animate="visible"
          custom={0}
          className="mb-5 sm:mb-8 inline-flex items-center gap-2 rounded-full border border-teal-500/20 bg-teal-500/5 px-3 py-1 text-xs sm:gap-2.5 sm:px-4 sm:py-1.5 sm:text-sm text-teal-400 backdrop-blur-sm"
        >
          <Sparkles className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
          <span>Now in Beta</span>
        </motion.div>

        {/* Headline */}
        <motion.h1
          variants={fadeUp}
          initial="hidden"
          animate="visible"
          custom={1}
          className="text-3xl font-bold leading-[1.15] tracking-tight sm:text-4xl md:text-5xl lg:text-6xl"
        >
          Deploy Your AI Telegram Bot{" "}
          <span className="gradient-text">in 60 Seconds</span>
        </motion.h1>

        {/* Subheadline */}
        <motion.p
          variants={fadeUp}
          initial="hidden"
          animate="visible"
          custom={2}
          className="mx-auto mt-4 max-w-md text-base text-gray-400 leading-relaxed sm:mt-6 sm:max-w-xl sm:text-lg"
        >
          No servers. No SSH. No DevOps. Just paste your bot token, configure a
          personality, and go live.
        </motion.p>

        {/* CTA Buttons */}
        <motion.div
          variants={fadeUp}
          initial="hidden"
          animate="visible"
          custom={3}
          className="mt-8 flex flex-col items-center gap-3 sm:mt-10 sm:flex-row sm:justify-center sm:gap-4"
        >
          <Link href="/signup" className="w-full sm:w-auto">
            <Button
              size="lg"
              className="group relative w-full overflow-hidden text-sm sm:w-auto sm:text-base"
            >
              <span className="relative z-10">Get Started Free</span>
              <span className="absolute inset-0 bg-gradient-to-r from-teal-400 to-cyan-400 opacity-0 transition-opacity duration-300 group-hover:opacity-100" />
            </Button>
          </Link>
          <Link
            href="#how-it-works"
            className="inline-flex items-center gap-1.5 text-sm text-gray-400 hover:text-teal-400 transition-colors duration-300"
          >
            See how it works
            <motion.span
              animate={{ y: [0, 3, 0] }}
              transition={{
                duration: 1.5,
                repeat: Infinity,
                ease: "easeInOut",
              }}
            >
              <ArrowDown className="h-3.5 w-3.5" />
            </motion.span>
          </Link>
        </motion.div>
      </div>
    </section>
  );
}
