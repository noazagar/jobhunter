import * as React from "react";
import { cn } from "@/lib/utils";

function Label({ className, ...props }: React.ComponentProps<"label">) {
  return (
    <label
      className={cn("font-mono text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase", className)}
      {...props}
    />
  );
}

export { Label };
