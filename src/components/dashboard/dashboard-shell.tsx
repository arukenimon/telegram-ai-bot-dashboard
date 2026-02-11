"use client";

import { SidebarProvider, useSidebar } from "@/components/dashboard/sidebar-context";
import { Sidebar } from "@/components/dashboard/sidebar";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";
import { Footer } from "@/components/layout/footer";
import { cn } from "@/utils";

/**
 * Main column (header + content + footer) that responds to sidebar collapsed state.
 * Uses min-h-screen so footer sticks to bottom when content is short.
 */
function DashboardMainColumn({ children }: { children: React.ReactNode }) {
  const { collapsed } = useSidebar();

  return (
    <div
      className={cn(
        "flex flex-1 flex-col min-h-0 min-w-0 transition-[margin] duration-200",
        collapsed ? "lg:ml-16" : "lg:ml-56"
      )}
    >
      <DashboardHeader />
      <div className="flex flex-1 flex-col min-h-0 pb-20 lg:pb-0">
        <div className="flex-1 min-h-0 overflow-auto pt-14 sm:pt-16">
          {children}
        </div>
        <div className="shrink-0 hidden lg:block">
          <Footer />
        </div>
      </div>
    </div>
  );
}

export function DashboardShell({ children }: { children: React.ReactNode }) {
  return (
    <SidebarProvider>
      <div className="flex min-h-dvh flex-1">
        <Sidebar />
        <DashboardMainColumn>{children}</DashboardMainColumn>
      </div>
    </SidebarProvider>
  );
}
