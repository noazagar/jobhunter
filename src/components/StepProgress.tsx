"use client";

import type { StepId, StepStatus } from "@/lib/types";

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

function Dot({ status, index }: { status: StepStatus; index: number }) {
  if (status === "done")
    return (
      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-500 text-white">
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="currentColor">
          <path d="M7.7 13.3 4.4 10l-1.1 1.1 4.4 4.4 9.4-9.4-1.1-1.1z" />
        </svg>
      </span>
    );
  if (status === "running")
    return (
      <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-indigo-600 text-white">
        <span className="absolute inset-0 animate-ping rounded-full bg-indigo-400 opacity-40" />
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
      </span>
    );
  if (status === "error")
    return <span className="flex h-8 w-8 items-center justify-center rounded-full bg-rose-500 font-bold text-white">!</span>;
  return (
    <span className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-slate-200 bg-white text-xs font-semibold text-slate-400">
      {index + 1}
    </span>
  );
}

export default function StepProgress({ steps }: { steps: StepState }) {
  return (
    <ol className="grid grid-cols-4 gap-2">
      {STEPS.map((s, i) => {
        const st = steps[s.id];
        return (
          <li key={s.id} className="flex flex-col items-center text-center">
            <div className="flex w-full items-center">
              <div className={`h-0.5 flex-1 ${i === 0 ? "invisible" : st.status === "pending" ? "bg-slate-200" : "bg-emerald-400"}`} />
              <Dot status={st.status} index={i} />
              <div
                className={`h-0.5 flex-1 ${
                  i === STEPS.length - 1 ? "invisible" : st.status === "done" ? "bg-emerald-400" : "bg-slate-200"
                }`}
              />
            </div>
            <span className={`mt-2 text-xs font-semibold ${st.status === "pending" ? "text-slate-400" : "text-slate-700"}`}>
              {s.label}
            </span>
            <span className="mt-0.5 min-h-[1rem] text-[11px] leading-tight text-slate-500">{st.message ?? ""}</span>
          </li>
        );
      })}
    </ol>
  );
}
