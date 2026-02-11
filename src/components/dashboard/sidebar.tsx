"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/utils";
import { useSidebar } from "@/components/dashboard/sidebar-context";
import {
  LayoutDashboard,
  Bot,
  BarChart3,
  Activity,
  Settings,
  CreditCard,
  ChevronLeft,
  ChevronRight,
  PawPrint,
} from "lucide-react";

const navItems = [
  {
    label: "Overview",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    label: "Bots",
    href: "/dashboard/bots",
    icon: Bot,
  },
  {
    label: "Analytics",
    href: "/dashboard/analytics",
    icon: BarChart3,
  },
  {
    label: "Activity",
    href: "/dashboard/activity",
    icon: Activity,
  },
  {
    label: "Subscription",
    href: "/dashboard/subscription",
    icon: CreditCard,
  },
  {
    label: "Settings",
    href: "/dashboard/settings",
    icon: Settings,
  },
];

/**
 * Dashboard sidebar navigation.
 * Collapsible on desktop, bottom bar on mobile.
 */
export function Sidebar() {
  const pathname = usePathname();
  const { collapsed, setCollapsed } = useSidebar();

  return (
    <>
      {/* Desktop Sidebar — fixed full height from top (logo + nav) */}
      <aside
        className={cn(
          "hidden lg:flex flex-col border-r border-[#2a2a2a] bg-[#0f0f0f] transition-all duration-200 fixed left-0 top-16 bottom-0 z-30",
          collapsed ? "w-16" : "w-56"
        )}
      >
        {/* OpenClaw logo + overlay collapse toggle */}
        <div
          className={cn(
            "relative shrink-0 border-b border-[#2a2a2a]",
            collapsed && "pr-5",
          )}
        >
          <Link
            href="/"
            className={cn(
              "flex items-center gap-3 py-[17.5px] font-bold text-white transition-all text-lg",
              collapsed ? "justify-start pl-3" : "gap-3 px-3",
            )}
          >
            <PawPrint className="h-7 w-7 shrink-0 text-teal-400" />
            {!collapsed && (
              <span className="text-lg">
                Open<span className="text-teal-400">Claw</span>
              </span>
            )}
          </Link>
          {/* Collapse toggle — overlay on right edge, centered with logo */}
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="absolute right-0 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 translate-x-1/2 items-center justify-center rounded-full border border-[#2a2a2a] bg-[#0f0f0f] text-gray-400 shadow-md transition-colors hover:border-teal-500/50 hover:bg-[#1a1a1a] hover:text-teal-400 cursor-pointer"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <ChevronLeft className="h-4 w-4" />
            )}
          </button>
        </div>
        <div className="flex flex-1 flex-col gap-1 p-3 pt-4 overflow-auto">
          {navItems.map((item) => {
            const isActive =
              pathname === item.href ||
              (item.href !== "/dashboard" && pathname.startsWith(item.href));

            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all",
                  isActive
                    ? "bg-teal-500/10 text-teal-400"
                    : "text-gray-400 hover:bg-[#1a1a1a] hover:text-white",
                  collapsed && "justify-center px-2",
                )}
                title={collapsed ? item.label : undefined}
              >
                <item.icon className="h-4.5 w-4.5 shrink-0" />
                {!collapsed && <span>{item.label}</span>}
              </Link>
            );
          })}
        </div>
      </aside>

      {/* Bottom Navigation */}
      {/* Mobile Bottom Navigation */}
      {/* Show only first 4 items for mobile nav to keep it simple */}
      <nav className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-around border-t border-[#2a2a2a] bg-[#0a0a0a]/95 backdrop-blur-md px-2 py-2 lg:hidden">
        {navItems.slice(0, 4).map((item) => {
          const isActive =
            pathname === item.href ||
            (item.href !== "/dashboard" && pathname.startsWith(item.href));

          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center gap-1 rounded-lg px-3 py-1.5 text-xs transition-colors",
                isActive ? "text-teal-400" : "text-gray-500",
              )}
            >
              <item.icon className="h-5 w-5" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
