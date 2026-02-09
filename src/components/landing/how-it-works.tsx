"use client";

import { motion } from "framer-motion";
import { MessageCircle, Brain, Rocket } from "lucide-react";
import { Card } from "@/components/ui/card";
import type { LucideIcon } from "lucide-react";

interface StepProps {
  number: number;
  title: string;
  description: string;
  icon: LucideIcon;
}

const steps: StepProps[] = [
  {
    number: 1,
    title: "Create a Telegram Bot",
    description:
      "Get your bot token from @BotFather in under a minute. It's free and takes just a few messages.",
    icon: MessageCircle,
  },
  {
    number: 2,
    title: "Configure Your AI",
    description:
      "Give your bot a personality with a custom system prompt. Make it a fitness coach, sales assistant, tutor — anything.",
    icon: Brain,
  },
  {
    number: 3,
    title: "Launch & Go Live",
    description:
      "Click one button and your bot is live on Telegram instantly. Simple, secure and fast connection to your bot.",
    icon: Rocket,
  },
];

const containerVariants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.2,
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 40 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] as const },
  },
};

function Step({ number, title, description, icon: Icon }: StepProps) {
  return (
    <motion.div variants={itemVariants}>
      <Card className="relative text-center group gradient-border glow-teal-hover transition-all duration-300 p-4 sm:p-6">
        {/* Step number badge */}
        <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 sm:-top-4">
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-teal-400 to-cyan-500 text-xs font-bold text-white shadow-lg shadow-teal-500/25 sm:h-8 sm:w-8 sm:text-sm">
            {number}
          </span>
        </div>

        {/* Icon */}
        <div className="mt-3 flex justify-center sm:mt-4">
          <div className="icon-container icon-container-lg rounded-2xl bg-teal-500/10 group-hover:bg-teal-500/15 transition-colors duration-300">
            <Icon className="h-5 w-5 text-teal-400 transition-transform duration-300 group-hover:scale-110 sm:h-6 sm:w-6" />
          </div>
        </div>

        <h3 className="mt-3 text-base font-semibold text-white sm:mt-4 sm:text-lg">
          {title}
        </h3>
        <p className="mt-1.5 text-xs text-gray-400 leading-relaxed sm:mt-2 sm:text-sm">
          {description}
        </p>
      </Card>
    </motion.div>
  );
}

/**
 * "How It Works" section — 3 steps with scroll-triggered stagger animation.
 * Mobile: stacked with reduced spacing. Tablet+: 3-column grid.
 */
export function HowItWorks() {
  return (
    <section
      id="how-it-works"
      className="relative px-4 py-14 sm:px-6 sm:py-20 md:py-24"
    >
      {/* Subtle section divider gradient */}
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-teal-500/20 to-transparent" />

      <div className="mx-auto max-w-4xl">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.5 }}
          className="text-center"
        >
          <h2 className="text-2xl font-bold text-white sm:text-3xl md:text-4xl">
            How It <span className="gradient-text-accent">Works</span>
          </h2>
          <p className="mx-auto mt-3 max-w-md text-sm text-gray-400 sm:mt-4 sm:max-w-lg sm:text-base">
            Three simple steps to deploy your AI-powered Telegram bot.
          </p>
        </motion.div>

        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-50px" }}
          className="mt-10 grid gap-6 sm:mt-14 sm:grid-cols-3 sm:gap-8"
        >
          {steps.map((step) => (
            <Step key={step.number} {...step} />
          ))}
        </motion.div>
      </div>
    </section>
  );
}
