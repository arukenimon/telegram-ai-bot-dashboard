import { Card } from "@/components/ui/card";

interface FeatureProps {
  icon: string;
  title: string;
  description: string;
}

const features: FeatureProps[] = [
  {
    icon: "⚡",
    title: "Instant Deployment",
    description:
      "Your bot goes live in under 2 seconds. No build steps, no provisioning, no waiting.",
  },
  {
    icon: "🤖",
    title: "Custom AI Personality",
    description:
      "Define exactly how your bot responds with a custom system prompt. Friendly, professional, quirky — your call.",
  },
  {
    icon: "📊",
    title: "Dashboard Control",
    description:
      "Start, stop, restart, and monitor your bots from one clean dashboard. Full lifecycle management.",
  },
  {
    icon: "🔒",
    title: "Secure by Default",
    description:
      "Encrypted tokens, isolated processes, zero shared state between bots. Your data stays yours.",
  },
  {
    icon: "🔄",
    title: "Auto Health Checks",
    description:
      "We monitor your bot every 5 minutes and alert you if something goes wrong. Auto-restart on failure.",
  },
  {
    icon: "📱",
    title: "Works Everywhere",
    description:
      "Your Telegram bot works on mobile, desktop, and web — anywhere Telegram runs.",
  },
];

function Feature({ icon, title, description }: FeatureProps) {
  return (
    <Card hover className="group">
      <div className="text-3xl transition-transform duration-200 group-hover:scale-110">
        {icon}
      </div>
      <h3 className="mt-4 text-base font-semibold text-white">{title}</h3>
      <p className="mt-2 text-sm text-gray-400 leading-relaxed">
        {description}
      </p>
    </Card>
  );
}

/**
 * Features grid section showcasing platform capabilities.
 */
export function Features() {
  return (
    <section className="px-4 py-20 bg-[#0d0d0d]">
      <div className="mx-auto max-w-5xl">
        <h2 className="text-center text-3xl font-bold text-white sm:text-4xl">
          Everything You Need
        </h2>
        <p className="mx-auto mt-4 max-w-lg text-center text-gray-400">
          Focus on your bot&apos;s personality. We handle the infrastructure.
        </p>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => (
            <Feature key={feature.title} {...feature} />
          ))}
        </div>
      </div>
    </section>
  );
}
