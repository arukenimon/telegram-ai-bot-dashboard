import Link from "next/link";
import { Suspense } from "react";
import { SignInForm } from "@/components/auth/signin-form";
import { PawPrint } from "lucide-react";

export const metadata = {
  title: "Sign In — OpenClaw",
  description: "Sign in to your OpenClaw account.",
};

/**
 * Sign-in page — email/password and Google OAuth.
 * Wrapped in Suspense for useSearchParams() in the form.
 */
export default function SignInPage() {
  return (
    <div className="flex items-center justify-center px-4 py-12 sm:py-20">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mb-4 flex items-center justify-center gap-2">
            <PawPrint className="h-8 w-8 text-teal-400" />
          </div>
          <h1 className="text-3xl font-bold text-white">Welcome Back</h1>
          <p className="mt-2 text-gray-400">
            Sign in to manage your bots and view analytics.
          </p>
        </div>

        <Suspense fallback={null}>
          <SignInForm />
        </Suspense>

        <p className="mt-6 text-center text-sm text-gray-500">
          Don&apos;t have an account?{" "}
          <Link href="/signup" className="text-teal-400 hover:underline">
            Sign up free
          </Link>
        </p>
      </div>
    </div>
  );
}
