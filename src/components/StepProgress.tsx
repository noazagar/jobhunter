"use client";

import type { StepId, StepStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { AnimatePresence, motion } from "framer-motion";
import { Check } from "lucide-react";

export const STEPS: { id: StepId; label: string }[] = [
  { id: "collecting", label: "Collecting" },
  { id: "filtering", label: "Filtering" },
  { id: "matching", label: "Matching" },
  { id: "drafting", label: "Drafting" },
];

export type StepState = Record<StepId, { status: StepStatus; message?: string }>;

export const initialSteps = (): StepState => ({
  collecting: { status: "pending" },
  filtering: { status: "pending" },
  matching: { status: "pending" },
  drafting: { status: "pending" },
});

function Marker({ status }: { status: StepStatus }) {
  return (
    <span className="relative flex size-6 shrink-0 items-center justify-center">
      <AnimatePresence mode="wait" initial={false}>
        {status === "done" && (
          <motion.span
            key="done"
            initial={{ scale: 0.5, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.6, opacity: 0 }}
            transition={{ type: "spring", stiffness: 520, damping: 28 }}
            className="flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground"
          >
            <Check className="size-3.5" strokeWidth={2.75} />
          </motion.span>
        )}
        {status === "running" && (
          <motion.span key="running" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="relative flex size-6 items-center justify-center">
            <span className="absolute size-6 animate-ping rounded-full bg-primary/30 motion-reduce:animate-none" />
            <span className="size-2.5 rounded-full bg-primary" />
          </motion.span>
        )}
        {status === "error" && (
          <motion.span
            key="error"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="flex size-6 items-center justify-center rounded-full bg-destructive text-xs font-semibold text-background"
          >
            !
          </motion.span>
        )}
        {status === "pending" && (
          <motion.span key="pending" className="size-2.5 rounded-full border border-border bg-card" />
        )}
      </AnimatePresence>
    </span>
  );
}

export default function StepProgress({ steps, live = false }: { steps: StepState; live?: boolean }) {
  return (
    <div>
      {live && (
        <div className="jh-scan" data-live="1" aria-hidden>
          <span />
        </div>
      )}
    <ol className="space-y-0" aria-live="polite">
      {STEPS.map((s, i) => {
        const st = steps[s.id];
        const last = i === STEPS.length - 1;
        return (
          <li key={s.id} className="grid grid-cols-[24px_1fr] gap-3">
            <div className="flex flex-col items-center">
              <Marker status={st.status} />
              {!last && (
                <span
                  className={cn("my-1 w-px flex-1", st.status === "done" ? "bg-primary/50" : "bg-border")}
                  style={{ minHeight: 16 }}
                />
              )}
            </div>
            <div className={cn("min-w-0", last ? "pb-0" : "pb-3")}>
              <p className={cn("text-sm font-medium", st.status === "pending" ? "text-muted-foreground" : "text-foreground")}>
                {s.label}
              </p>
              {st.message && <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{st.message}</p>}
            </div>
          </li>
        );
      })}
    </ol>
    </div>
  );
}
