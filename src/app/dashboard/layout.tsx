import { DashboardShell } from "@/components/dashboard/dashboard-shell";

/**
 * Dashboard layout: sidebar (open/collapsed) + main column (header, content, footer).
 * Main column margin follows sidebar state; footer stays at bottom of viewport when content is short.
 */
export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <DashboardShell>{children}</DashboardShell>;
}
