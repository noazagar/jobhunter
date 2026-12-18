import * as React from "react";
import { cn } from "@/lib/utils";

export const fieldClass =
  "w-full rounded-xl border border-input bg-muted px-3 text-sm text-foreground outline-none transition-[border-color,background-color] duration-200 placeholder:text-muted-foreground hover:border-primary focus:border-primary focus:outline-none focus-visible:border-primary focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50";

function Input({ className, ...props }: React.ComponentProps<"input">) {
  return <input className={cn(fieldClass, "h-10", className)} {...props} />;
}

export { Input };
