"use client";

import { usePathname } from "next/navigation";
import { Footer } from "@/components/layout/footer";

/**
 * Renders Footer only when not on dashboard routes.
 * Dashboard has its own footer inside the page content area.
 */
export function ConditionalFooter() {
  const pathname = usePathname();
  if (pathname?.startsWith("/dashboard")) return null;
  return <Footer />;
}
