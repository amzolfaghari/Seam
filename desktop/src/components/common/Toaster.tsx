import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Info, XCircle } from "lucide-react";
import { EmojiText } from "@/components/common/EmojiText";
import { useApp } from "@/store/app";

const ICONS = {
  success: <CheckCircle2 className="size-4 text-ok" />,
  error: <XCircle className="size-4 text-danger" />,
  info: <Info className="size-4 text-accent" />,
};

export function Toaster() {
  const toasts = useApp((s) => s.toasts);
  const dismiss = useApp((s) => s.dismissToast);
  return (
    <div className="pointer-events-none fixed end-5 bottom-5 z-[60] flex w-[320px] flex-col items-end gap-2">
      <AnimatePresence initial={false}>
        {toasts.map((t) => (
          <motion.button
            key={t.id}
            layout
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, x: 24, transition: { duration: 0.15 } }}
            transition={{ type: "spring", stiffness: 420, damping: 32 }}
            onClick={() => dismiss(t.id)}
            className="pointer-events-auto flex w-full items-center gap-2.5 rounded-lg border border-line-strong bg-raised/95 px-3 py-2.5 text-start text-[13px] text-fg shadow-pop backdrop-blur"
          >
            {ICONS[t.kind]}
            <span dir="auto" className="min-w-0 flex-1 truncate">
              <EmojiText text={t.message} />
            </span>
          </motion.button>
        ))}
      </AnimatePresence>
    </div>
  );
}
