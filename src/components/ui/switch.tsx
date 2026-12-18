"use client";

import * as SwitchPrimitive from "@radix-ui/react-switch";
import * as React from "react";
import { cn } from "@/lib/utils";

function Switch({ className, ...props }: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        "peer inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border border-border transition-[transform,background-color,box-shadow,border-color] duration-200 outline-none hover:scale-105 hover:ring-4 hover:ring-primary/20 focus-visible:ring-4 focus-visible:ring-primary/20 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transform-none data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=unchecked]:bg-foreground/10",
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="pointer-events-none block size-4 rounded-full bg-white shadow-sm transition-transform data-[state=checked]:translate-x-4 data-[state=unchecked]:translate-x-0.5" />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
