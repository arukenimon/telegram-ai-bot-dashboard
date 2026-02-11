import { Sidebar } from "@/components/dashboard/sidebar";

/**
 * Dashboard layout with sidebar navigation.
 * Wraps all /dashboard/* pages.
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
