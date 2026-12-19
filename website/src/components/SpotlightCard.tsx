import type { HTMLAttributes, MouseEvent, ReactNode } from "react";
import { cn } from "@/lib/utils";

interface SpotlightCardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
}

export function SpotlightCard({ children, className, onMouseMove, ...rest }: SpotlightCardProps) {
  function handleMove(e: MouseEvent<HTMLDivElement>) {
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--spot-x", `${e.clientX - rect.left}px`);
    el.style.setProperty("--spot-y", `${e.clientY - rect.top}px`);
    onMouseMove?.(e);
  }

  return (
    <div
      onMouseMove={handleMove}
      className={cn("spotlight-card rounded-2xl overflow-hidden", className)}
      {...rest}
    >
      {children}
    </div>
  );
}
