import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { motion } from "framer-motion";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: ReactNode;
  action?: ReactNode;
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      className="flex flex-1 flex-col items-center justify-center px-8 py-16 text-center"
    >
      <div className="relative mb-5">
        <div className="absolute inset-0 -m-6 rounded-full bg-accent-soft blur-2xl" />
        <div className="relative flex size-12 items-center justify-center rounded-xl border border-line bg-elevated shadow-xs">
          <Icon className="size-5 text-muted" strokeWidth={1.75} />
        </div>
      </div>
      <h3 className="text-[14px] font-medium text-fg">{title}</h3>
      <p className="mt-1.5 max-w-[340px] text-[13px] leading-relaxed text-muted">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </motion.div>
  );
}
