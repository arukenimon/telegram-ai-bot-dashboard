"use client";

import { usePathname } from "next/navigation";
import { Navbar } from "@/components/layout/navbar";
import { ConditionalFooter } from "@/components/layout/conditional-footer";

/**
 * Wraps app content: shows full-width Navbar + top padding only when NOT on dashboard.
 * On dashboard, no Navbar (dashboard has its own header beside sidebar) and no padding.
 */
export function LayoutShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isDashboard = pathname?.startsWith("/dashboard");

  if (isDashboard) {
    return (
      <>
        <main className="flex-1 min-h-0">{children}</main>
        <ConditionalFooter />
      </>
    );
  }

  
  return (
    <>
      <Navbar />
      <div className="flex flex-1 flex-col min-h-0 pt-14 sm:pt-16">
        <main className="flex-1 min-h-0">{children}</main>
        <ConditionalFooter />
      </div>
    </>
  );
}
