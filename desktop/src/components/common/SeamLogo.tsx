import { cn } from "@/lib/utils";

interface SeamLogoProps {
  /** Render inside a rounded dark obsidian squircle tile (`true` by default). */
  tile?: boolean;
  /** Render both paths in solid `currentColor` with a transparent background. */
  monochrome?: boolean;
  size?: number;
  className?: string;
}

/**
 * Seam master geometric emblem:
 * 180-degree rotationally symmetric interlocking chamfered C-blocks forming
 * a negative-space "S" on an obsidian #09090B backing.
 */
export function SeamLogo({
  tile = true,
  monochrome = false,
  size = 22,
  className,
}: SeamLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn("shrink-0 select-none", className)}
    >
      {tile && !monochrome && (
        <rect
          x="1"
          y="1"
          width="98"
          height="98"
          rx="22"
          fill="#09090B"
          className="stroke-black/15 dark:stroke-white/10"
          strokeWidth="2"
        />
      )}
      <path
        d="M26 20 H64 V32 H32 V52 H64 V64 H20 V26 Z"
        fill={monochrome ? "currentColor" : "#F4F4F5"}
      />
      <path
        d="M36 36 H80 V74 L74 80 H36 V68 H68 V48 H36 Z"
        fill={monochrome ? "currentColor" : "#6366F1"}
      />
    </svg>
  );
}
