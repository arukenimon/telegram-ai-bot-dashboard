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
  return (
    <div className="flex flex-1">
      <Sidebar />
      {/* Spacer for fixed sidebar - hidden on mobile */}
      <div className="hidden lg:block w-56 flex-shrink-0" />
      <div className="flex-1 overflow-auto pb-20 lg:pb-0">{children}</div>
    </div>
  );
}
