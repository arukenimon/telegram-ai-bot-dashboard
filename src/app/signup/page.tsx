import { SignupForm } from "@/components/auth/signup-form";

export const metadata = {
  title: "Sign Up — OpenClaw",
  description: "Create your account and launch your AI Telegram bot.",
};

/**
 * Signup page — centered card layout with combined account + bot creation.
 */
export default function SignUpPage() {
  return (
    <div className="flex items-center justify-center px-4 py-12 sm:py-20">
      <div className="w-full max-w-lg">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold text-white">
            Create Your OpenClaw Bot
          </h1>
          <p className="mt-2 text-gray-400">
            Your AI bot will be live on Telegram in under 60 seconds.
          </p>
        </div>

        <SignupForm />

        <p className="mt-6 text-center text-sm text-gray-500">
          Already have an account?{" "}
          <a href="/signup" className="text-teal-400 hover:underline">
            Sign in
          </a>
        </p>
      </div>
    </div>
  );
}
