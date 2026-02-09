"use client";

import { useState, useCallback } from "react";
import Link from "next/link";
import { SignupForm } from "@/components/auth/signup-form";
import { DemoVideo } from "@/components/auth/demo-video";

/**
 * Signup page content (client component).
 * Desktop: form on the left, portrait demo video on the right.
 * Mobile: form on top, video below (only when toggled).
 */
export function SignUpContent() {
  const [showVideo, setShowVideo] = useState(false);

  const handleVideoToggle = useCallback((visible: boolean) => {
    setShowVideo(visible);
  }, []);

  return (
    <div className="px-4 py-12 sm:py-20">
      <div className="mx-auto max-w-6xl">
        {/* Desktop: side-by-side. Mobile: stacked. */}
        <div className="flex flex-col items-start gap-8 lg:flex-row lg:justify-center">
          {/* Left column — form */}
          <div className="w-full max-w-lg">
            <div className="mb-8 text-center">
              <h1 className="text-3xl font-bold text-white">
                Create Your OpenClaw Bot
              </h1>
              <p className="mt-2 text-gray-400">
                Your AI bot will be live on Telegram in under 60 seconds.
              </p>
            </div>

            <SignupForm onVideoToggle={handleVideoToggle} />

            <p className="mt-6 text-center text-sm text-gray-500">
              Already have an account?{" "}
              <Link href="/signin" className="text-teal-400 hover:underline">
                Sign in
              </Link>
            </p>
          </div>

          {/* Right column — portrait demo video (desktop: sticky sidebar) */}
          {showVideo && (
            <div className="w-full lg:sticky lg:top-24 lg:w-auto lg:max-w-[300px]">
              <DemoVideo visible={showVideo} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
