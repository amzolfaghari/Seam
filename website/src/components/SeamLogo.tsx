import { cn } from "@/lib/utils";

interface SeamLogoProps {
  size?: number;
  className?: string;
}

export function SeamLogo({ size = 32, className }: SeamLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 100 100"
      width={size}
      height={size}
      aria-hidden="true"
      className={cn(
        "shrink-0 rounded-[22%] ring-1 ring-white/[0.12] shadow-sm",
        className
      )}
    >
      <rect width="100" height="100" rx="22" fill="#09090B" />
      <path d="M26 20 H64 V32 H32 V52 H64 V64 H20 V26 Z" fill="#F4F4F5" />
      <path d="M36 36 H80 V74 L74 80 H36 V68 H68 V48 H36 Z" fill="#6366F1" />
    </svg>
  );
}
