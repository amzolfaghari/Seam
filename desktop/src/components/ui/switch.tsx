import * as React from "react";
import * as SwitchPrimitive from "@radix-ui/react-switch";
import { cn } from "@/lib/utils";

export const Switch = React.forwardRef<
  React.ComponentRef<typeof SwitchPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitive.Root>
>(({ className, ...props }, ref) => (
  <SwitchPrimitive.Root
    ref={ref}
    className={cn(
      "peer inline-flex h-[20px] w-[34px] shrink-0 cursor-pointer items-center rounded-full border border-line p-[2px] transition-colors duration-200",
      "bg-[var(--bg-switch-track)] data-[state=checked]:border-[var(--accent-primary)]/45 data-[state=checked]:bg-[var(--accent-primary)]",
      "disabled:cursor-not-allowed disabled:opacity-40",
      className,
    )}
    {...props}
  >
    <SwitchPrimitive.Thumb
      className={cn(
        "pointer-events-none block size-[14px] rounded-full bg-[var(--bg-switch-thumb)] shadow-sm transition-transform duration-200 ease-out",
        "data-[state=checked]:translate-x-[14px] rtl:data-[state=checked]:-translate-x-[14px] data-[state=checked]:bg-white",
      )}
    />
  </SwitchPrimitive.Root>
));
Switch.displayName = "Switch";
