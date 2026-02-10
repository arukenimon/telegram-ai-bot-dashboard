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
      <div className="flex-1 overflow-auto pb-20 lg:pb-0">{children}</div>
    </div>
  );
}
