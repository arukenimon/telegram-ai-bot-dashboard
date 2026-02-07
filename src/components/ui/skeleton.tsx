import { cn } from "@/utils";

interface SkeletonProps {
  className?: string;
}

/**
 * Skeleton loading placeholder — matches the shape of the content it replaces.
 */
export function Skeleton({ className }: SkeletonProps) {
  return (
    <div
      className={cn(
        "animate-pulse rounded-lg bg-[#252525]",
        className
      )}
    />
  );
}

/**
 * Skeleton card for the dashboard bot cards while loading.
 */
export function BotCardSkeleton() {
  return (
    <div className="rounded-xl border border-[#2a2a2a] bg-[#1e1e1e] p-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Skeleton className="h-3 w-3 rounded-full" />
          <div className="space-y-2">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="h-4 w-56" />
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Skeleton className="h-7 w-20 rounded-full" />
          <Skeleton className="h-8 w-16 rounded-lg" />
          <Skeleton className="h-8 w-16 rounded-lg" />
        </div>
      </div>
    </div>
  );
}
