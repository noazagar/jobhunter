"use client";

import * as SliderPrimitive from "@radix-ui/react-slider";
import * as React from "react";
import { cn } from "@/lib/utils";

function Slider({ className, ...props }: React.ComponentProps<typeof SliderPrimitive.Root>) {
  return (
    <SliderPrimitive.Root
      className={cn("relative flex w-full touch-none items-center py-1 select-none", className)}
      {...props}
    >
      <SliderPrimitive.Track className="relative h-1 w-full grow overflow-hidden rounded-full bg-foreground/10">
        <SliderPrimitive.Range className="absolute h-full bg-primary" />
      </SliderPrimitive.Track>
      <SliderPrimitive.Thumb className="block size-4 cursor-grab rounded-full border border-primary bg-card shadow-sm ring-primary/15 transition-[transform,box-shadow] duration-200 hover:scale-125 hover:ring-4 hover:ring-primary/30 focus-visible:ring-4 focus-visible:outline-none active:scale-110 active:cursor-grabbing motion-reduce:transform-none" />
    </SliderPrimitive.Root>
  );
}

export { Slider };
