"use client";

import { motion } from "framer-motion";
import {
  Zap,
  Bot,
  LayoutDashboard,
  Shield,
  RefreshCw,
  Smartphone,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import type { LucideIcon } from "lucide-react";

interface FeatureProps {
  icon: LucideIcon;
  title: string;
  description: string;
  gradient: string;
}

const features: FeatureProps[] = [
  {
    icon: Zap,
    title: "Instant Deployment",
    description:
      "Your bot goes live in under 2 seconds. No build steps, no provisioning, no waiting.",
    gradient: "from-yellow-400/15 to-orange-400/15",
  },
  {
    icon: Bot,
    title: "Custom AI Personality",
    description:
      "Define exactly how your bot responds with a custom system prompt. Friendly, professional, quirky — your call.",
    gradient: "from-teal-400/15 to-cyan-400/15",
  },
  {
    icon: LayoutDashboard,
    title: "Dashboard Control",
    description:
      "Start, stop, restart, and monitor your bots from one clean dashboard. Full lifecycle management.",
    gradient: "from-blue-400/15 to-indigo-400/15",
  },
  {
    icon: Shield,
    title: "Secure by Default",
    description:
      "Encrypted tokens, isolated processes, zero shared state between bots. Your data stays yours.",
    gradient: "from-green-400/15 to-emerald-400/15",
  },
  {
    icon: RefreshCw,
    title: "Auto Health Checks",
    description:
      "We monitor your bot every 5 minutes and alert you if something goes wrong. Auto-restart on failure.",
    gradient: "from-violet-400/15 to-purple-400/15",
  },
  {
    icon: Smartphone,
    title: "Works Everywhere",
    description:
      "Your Telegram bot works on mobile, desktop, and web — anywhere Telegram runs.",
    gradient: "from-pink-400/15 to-rose-400/15",
  },
];

const containerVariants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.1,
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 30, scale: 0.95 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.5, ease: [0.22, 1, 0.36, 1] as const },
  },
};

function Feature({ icon: Icon, title, description, gradient }: FeatureProps) {
  return (
    <motion.div variants={itemVariants}>
      <Card
        hover
        className="group relative h-full overflow-hidden gradient-border glow-teal-hover transition-all duration-300 p-4 sm:p-6"
      >
        {/* Hover gradient overlay */}
        <div
          className={`absolute inset-0 bg-gradient-to-br ${gradient} opacity-0 group-hover:opacity-100 transition-opacity duration-500 rounded-xl`}
        />

        <div className="relative">
          {/* Icon with gradient background */}
          <div
            className={`icon-container icon-container-md rounded-xl bg-gradient-to-br ${gradient} transition-transform duration-300 group-hover:scale-110`}
          >
            <Icon className="h-4 w-4 text-white/90 sm:h-5 sm:w-5" />
          </div>

          <h3 className="mt-3 text-sm font-semibold text-white sm:mt-4 sm:text-base">
            {title}
          </h3>
          <p className="mt-1.5 text-xs text-gray-400 leading-relaxed group-hover:text-gray-300 transition-colors duration-300 sm:mt-2 sm:text-sm">
            {description}
          </p>
        </div>
      </Card>
    </motion.div>
  );
}

/**
 * Features grid — scroll-triggered stagger with gradient icon accents.
 * Mobile: single column with compact cards. Tablet: 2 cols. Desktop: 3 cols.
 */
export function Features() {
  return (
    <section className="relative px-4 py-14 sm:px-6 sm:py-20 md:py-24">
      {/* Section background gradient */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0a0a0a] via-[#0d0d0d] to-[#0a0a0a]" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-violet-500/20 to-transparent" />

      <div className="relative mx-auto max-w-5xl">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-80px" }}
          transition={{ duration: 0.5 }}
          className="text-center"
        >
          <h2 className="text-2xl font-bold text-white sm:text-3xl md:text-4xl">
            Everything You <span className="gradient-text">Need</span>
          </h2>
          <p className="mx-auto mt-3 max-w-md text-sm text-gray-400 sm:mt-4 sm:max-w-lg sm:text-base">
            Focus on your bot&apos;s personality. We handle the infrastructure.
          </p>
        </motion.div>

        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-50px" }}
          className="mt-8 grid gap-4 sm:mt-14 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3"
        >
          {features.map((feature) => (
            <Feature key={feature.title} {...feature} />
          ))}
        </motion.div>
      </div>
    </section>
  );
}
