import { cn } from "@/utils";
import type { HTMLAttributes } from "react";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  hover?: boolean;
}

export function Card({ hover = false, className, children, ...props }: CardProps) {
  return (
    <div
      className={cn(
        "rounded-xl border border-[#2a2a2a] bg-[#1e1e1e] p-4 sm:p-6",
        hover && "transition-colors duration-150 hover:border-[#333]",
        className
      )}
      {...props}
    >
      {children}
    </div>
  );
}
