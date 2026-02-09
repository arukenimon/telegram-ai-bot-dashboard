import Link from "next/link";
import { SignInForm } from "@/components/auth/signin-form";

export const metadata = {
  title: "Sign In — OpenClaw",
  description: "Sign in to your OpenClaw account.",
};

/**
 * Sign-in page — email and password only. Redirects to dashboard when authenticated.
 */
export default function SignInPage() {
  return (
    <div className="flex items-center justify-center px-4 py-12 sm:py-20">
      <div className="w-full max-w-lg">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold text-white">Sign In</h1>
          <p className="mt-2 text-gray-400">
            Sign in to manage your bots and account.
          </p>
        </div>

        <SignInForm />

        <p className="mt-6 text-center text-sm text-gray-500">
          Don&apos;t have an account?{" "}
          <Link href="/signup" className="text-teal-400 hover:underline">
            Sign up
          </Link>
        </p>
      </div>
    </div>
  );
}
