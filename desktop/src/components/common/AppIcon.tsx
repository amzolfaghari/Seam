import { cn, hueFor } from "@/lib/utils";

interface AppIconProps {
  appName: string;
  iconBase64?: string | null;
  className?: string;
}

/** App icon from the phone, or a tasteful monogram fallback. */
export function AppIcon({ appName, iconBase64, className }: AppIconProps) {
  if (iconBase64) {
    return (
      <img
        src={`data:image/png;base64,${iconBase64}`}
        alt=""
        draggable={false}
        className={cn("size-8 shrink-0 rounded-lg border border-line object-cover", className)}
      />
    );
  }
  const hue = hueFor(appName);
  const letter = Array.from(appName.trim())[0]?.toUpperCase() ?? "?";
  return (
    <div
      aria-hidden
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-lg border text-[13px] font-semibold",
        className,
      )}
      style={{
        color: `hsl(${hue} 70% var(--monogram-fg-l))`,
        background: `hsl(${hue} 60% 50% / var(--monogram-bg-a))`,
        borderColor: `hsl(${hue} 60% 55% / var(--monogram-border-a))`,
      }}
    >
      {letter}
    </div>
  );
}
