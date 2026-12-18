import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type = "text", ...props }, ref) => (
    <input
      ref={ref}
      type={type}
      spellCheck={false}
      className={cn(
        "flex h-8 w-full min-w-0 rounded-md border border-line bg-surface px-2.5 text-[13px] text-fg placeholder:text-subtle",
        "transition-[border-color,box-shadow] duration-150 outline-none",
        "hover:border-line-strong focus-visible:border-[var(--accent-primary)]/50 focus-visible:ring-[3px] focus-visible:ring-[var(--accent-primary)]/15 focus-visible:outline-none",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = "Input";
