"use client";

import type { StepId } from "@/lib/types";
import { cn } from "@/lib/utils";

const COPY: Record<"idle" | "done" | StepId, string> = {
  idle: "Ready to scan",
  collecting: "Scanning listings",
  filtering: "Checking the radius",
  matching: "Scoring the fit",
  drafting: "Writing the drafts",
  done: "Scan complete",
};

export default function SearchLens({
  phase,
  className,
}: {
  phase: "idle" | "done" | StepId;
  className?: string;
}) {
  const live = phase !== "idle" && phase !== "done";
  return (
    <div className={cn("jh-lens jh-enter-radar", live && "is-live", phase === "done" && "is-done", className)} data-phase={phase} aria-hidden>
      <div className="jh-lens-stage">
        <svg viewBox="0 0 160 160" className="jh-radar-svg">
          <g className="jh-radar-tick" fill="none" stroke="currentColor" strokeWidth="1">
            <circle cx="80" cy="80" r="70" strokeDasharray="2 4" />
            <circle cx="80" cy="80" r="48" strokeDasharray="1.5 3" />
            <path d="M80 6 V16 M80 144 V154 M6 80 H16 M144 80 H154 M22 22 L29 29 M138 22 L131 29 M22 138 L29 131 M138 138 L131 131" />
          </g>
          <circle className="jh-sonar" cx="80" cy="80" r="62" fill="none" stroke="#2563EB" strokeWidth="1" />
          <circle className="jh-sonar jh-sonar-b" cx="80" cy="80" r="62" fill="none" stroke="#2563EB" strokeWidth="1" />
          <g className="jh-needle">
            <line x1="80" y1="80" x2="80" y2="14" stroke="#3B82F6" strokeWidth="1" />
            <circle cx="80" cy="14" r="2.5" fill="#60A5FA" />
          </g>
          <g transform="translate(80 80)">
            <circle cx="-4" cy="-6" r="20" fill="var(--card)" stroke="var(--primary)" strokeWidth="3" />
            <circle cx="-4" cy="-6" r="11" fill="none" stroke="var(--primary)" strokeWidth="1.5" />
            <path d="M10 8 L26 24" fill="none" stroke="var(--primary)" strokeWidth="3.5" strokeLinecap="round" />
          </g>
        </svg>
      </div>
      <p className="jh-lens-caption">
        <span className="jh-status-dot" />
        {COPY[phase]}
      </p>
    </div>
  );
}
