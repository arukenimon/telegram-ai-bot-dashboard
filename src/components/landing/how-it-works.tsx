import { Card } from "@/components/ui/card";

interface StepProps {
  number: number;
  title: string;
  description: string;
  icon: string;
}

const steps: StepProps[] = [
  {
    number: 1,
    title: "Create a Telegram Bot",
    description:
      "Get your bot token from @BotFather in under a minute. It's free and takes just a few messages.",
    icon: "💬",
  },
  {
    number: 2,
    title: "Configure Your AI",
    description:
      "Give your bot a personality with a custom system prompt. Make it a fitness coach, sales assistant, tutor — anything.",
    icon: "🧠",
  },
  {
    number: 3,
    title: "Launch & Go Live",
    description:
      "Click one button and your bot is live on Telegram instantly. Start chatting with it right away.",
    icon: "🚀",
  },
];

function Step({ number, title, description, icon }: StepProps) {
  return (
    <Card className="relative text-center">
      <div className="absolute -top-4 left-1/2 -translate-x-1/2">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-teal-500 text-sm font-bold text-white">
          {number}
        </span>
      </div>
      <div className="mt-4 text-4xl">{icon}</div>
      <h3 className="mt-4 text-lg font-semibold text-white">{title}</h3>
      <p className="mt-2 text-sm text-gray-400 leading-relaxed">{description}</p>
    </Card>
  );
}

/**
 * "How It Works" section — 3 clear steps with icons.
 */
export function HowItWorks() {
  return (
    <section id="how-it-works" className="px-4 py-20">
      <div className="mx-auto max-w-4xl">
        <h2 className="text-center text-3xl font-bold text-white sm:text-4xl">
          How It Works
        </h2>
        <p className="mx-auto mt-4 max-w-lg text-center text-gray-400">
          Three simple steps to deploy your AI-powered Telegram bot.
        </p>

        <div className="mt-12 grid gap-8 sm:grid-cols-3">
          {steps.map((step) => (
            <Step key={step.number} {...step} />
          ))}
        </div>
      </div>
    </section>
  );
}
