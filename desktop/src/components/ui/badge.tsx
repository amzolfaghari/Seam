import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-[5px] border px-1.5 h-[19px] text-[10.5px] font-medium whitespace-nowrap [&_svg]:size-3",
  {
    variants: {
      variant: {
        neutral: "border-line bg-[var(--bg-subtle)] text-muted",
        accent: "border-[var(--accent-border)] bg-accent-soft text-accent",
        ok: "border-[var(--ok-border)] bg-ok-soft text-ok",
        warn: "border-[var(--warn-border)] bg-warn-soft text-warn",
        danger: "border-[var(--danger-border)] bg-danger-soft text-danger",
      },
    },
    defaultVariants: { variant: "neutral" },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
