"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { applicationPacket, applicationSubject, handoff } from "@/lib/application";
import type { CvDraft, Drafts, Profile, RankedListing, Source } from "@/lib/types";
import { travelLabel } from "@/lib/travel";
import { cn } from "@/lib/utils";
import { animate, AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Banknote, Building2, Check, Clock, Copy, Download, ExternalLink, Globe, MapPin, Send, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";

export const SOURCE_STYLE: Record<Source, { label: string }> = {
  indeed: { label: "Indeed" },
  linkedin: { label: "LinkedIn" },
  karriere: { label: "karriere.at" },
  willhaben: { label: "willhaben" },
  ams: { label: "AMS" },
  remote: { label: "Remote boards" },
  demo: { label: "Demo" },
};

function formatDistance(l: RankedListing): string {
  if (l.distanceKm == null) return "distance unknown";
  if (l.geoPrecision === "city" && l.distanceKm < 2) return "city area";
  const approx = l.geoPrecision === "district" || l.geoPrecision === "city" ? "~" : "";
  const km = l.distanceKm < 1 ? `${Math.round(l.distanceKm * 1000)} m` : `${l.distanceKm.toFixed(1)} km`;
  const coarse = l.geoPrecision === "district" || l.geoPrecision === "city";
  const walk = !coarse && l.distanceKm <= 8 ? ` · ${travelLabel(l.distanceKm)}` : "";
  return `${approx}${km}${walk}${coarse ? " · city centre" : ""}`;
}

function formatPosted(postedAt: string | null): string | null {
  if (!postedAt) return null;
  const d = new Date(postedAt);
  if (Number.isNaN(d.getTime())) return postedAt;
  const days = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;
  return d.toLocaleDateString();
}

function ScoreRing({ score }: { score: number }) {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(0);
  const r = 20;
  const c = 2 * Math.PI * r;

  useEffect(() => {
    const controls = animate(0, score, {
      duration: reduce ? 0 : 0.7,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => setShown(Math.round(v)),
    });
    return () => controls.stop();
  }, [score, reduce]);

  const tone = shown >= 75 ? "text-primary" : shown >= 50 ? "text-primary/70" : "text-muted-foreground";

  return (
    <div className="relative size-14 shrink-0">
      <svg viewBox="0 0 56 56" className="size-14 -rotate-90">
        <circle cx="28" cy="28" r={r} className="fill-none stroke-foreground/10" strokeWidth="4" />
        <circle
          cx="28"
          cy="28"
          r={r}
          className={cn("fill-none stroke-current", tone)}
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (shown / 100) * c}
        />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-sm font-semibold text-foreground tabular-nums">
        {shown}
      </span>
    </div>
  );
}

function Collapse({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <motion.div
      initial={false}
      animate={{ height: open ? "auto" : 0, opacity: open ? 1 : 0 }}
      transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
      className="overflow-hidden"
    >
      {children}
    </motion.div>
  );
}

function DraftSection({ title, text }: { title: string; text: string }) {
  const [open, setOpen] = useState(true);
  return (
    <div className="rounded-xl border border-border">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full cursor-pointer items-center justify-between px-3 py-2.5 text-left text-sm font-medium"
      >
        {title}
        <span className="text-xs font-normal text-muted-foreground">{open ? "Hide" : "Show"}</span>
      </button>
      <Collapse open={open}>
        <p className="px-3 pb-3 text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">{text}</p>
      </Collapse>
    </div>
  );
}

function draftText(drafts: Drafts | undefined, part: "letter" | "email"): string | null {
  if (!drafts) return null;
  if (part === "letter") return drafts.coverLetter;
  return `Subject: ${drafts.emailSubject}\n\n${drafts.emailBody}`;
}

export interface ApplicationDraft {
  status: "drafted" | "sent";
  summary: string;
  letter: string;
  packet: string;
  email: string | null;
}

function ApproveDialog({
  listing,
  profile,
  open,
  onClose,
  applicationStatus,
  onApplication,
}: {
  listing: RankedListing;
  profile: Profile;
  open: boolean;
  onClose: () => void;
  applicationStatus: "drafted" | "sent" | null;
  onApplication?: (draft: ApplicationDraft) => void;
}) {
  const titleId = useId();
  const [mounted, setMounted] = useState(false);
  const [draft, setDraft] = useState<CvDraft | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [copied, setCopied] = useState(false);
  const onApplicationRef = useRef(onApplication);
  onApplicationRef.current = onApplication;

  useEffect(() => {
    // Portals need a document, which does not exist during server render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    let cancel = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStatus("loading");
    setDraft(null);
    setCopied(false);
    fetch("/api/draft", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ listing, profile }),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("draft failed");
        return (await res.json()) as CvDraft;
      })
      .then((next) => {
        if (!cancel) {
          setDraft(next);
          setStatus("ready");
        }
      })
      .catch(() => {
        if (!cancel) setStatus("error");
      });
    return () => {
      cancel = true;
    };
  }, [open, listing, profile]);

  useEffect(() => {
    if (!open || !draft) return;
    onApplicationRef.current?.({
      status: "drafted",
      summary: draft.summary,
      letter: draft.letter,
      packet: applicationPacket(listing, draft),
      email: listing.contactEmail ?? null,
    });
  }, [open, draft, listing]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
      <motion.div key="approve" className="fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center sm:p-6">
        <motion.button
          type="button"
          aria-label="Close dialog"
          className="absolute inset-0 cursor-pointer bg-black/55 backdrop-blur-[2px]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        />
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          initial={{ opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 10, scale: 0.98 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 max-h-[min(640px,calc(100vh-2rem))] w-full max-w-lg overflow-y-auto rounded-2xl border border-border bg-card p-5 text-card-foreground shadow-2xl outline-none sm:p-6"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase">Approve</p>
              <h2 id={titleId} className="mt-1 text-lg font-semibold tracking-tight">
                {listing.title}
              </h2>
              <p className="mt-0.5 text-sm text-muted-foreground">{listing.company}</p>
            </div>
            <Button type="button" variant="ghost" size="icon" aria-label="Close" onClick={onClose}>
              <X />
            </Button>
          </div>

          <p className="mt-4 rounded-xl border border-border bg-muted px-3 py-2.5 text-xs leading-relaxed text-muted-foreground">
            This CV only repeats what you wrote, rearranged for this job. Send files the application and opens a mail draft when there is an email, or the posting when there is not. The board&apos;s own submit button is still theirs.
          </p>

          <div className="mt-4 space-y-3 text-sm">
            {status === "loading" && <p className="text-muted-foreground">Drafting a CV from your profile…</p>}
            {status === "error" && <p className="text-destructive">The CV could not be drafted. Nothing was sent.</p>}
            {draft && (
              <>
                <p className="leading-relaxed">{draft.summary}</p>
                <DraftList title="Highlighted for this job" items={draft.highlights} empty="Add a background or skills so there is something real to highlight." />
                <DraftList title="Also in your profile" items={draft.also} empty="Nothing else was listed." />
                <DraftList title="Left off — not in your profile" items={draft.leftOff} empty="No extra requirements were pulled from the posting." />
                <DraftSection title="Letter" text={draft.letter} />
              </>
            )}
          </div>

          <div className="mt-5 flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Close
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!draft}
              onClick={() => {
                if (!draft) return;
                void navigator.clipboard.writeText(applicationPacket(listing, draft)).then(
                  () => setCopied(true),
                  () => setCopied(false),
                );
              }}
            >
              <Copy />
              {copied ? "Copied" : "Copy"}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={!draft}
              onClick={() => {
                if (!draft) return;
                const blob = new Blob([applicationPacket(listing, draft)], { type: "text/plain" });
                const url = URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.href = url;
                a.download = `cv-${listing.company.replace(/[^\w]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "job"}.txt`;
                a.click();
                URL.revokeObjectURL(url);
              }}
            >
              <Download />
              Download
            </Button>
            <Button asChild variant="outline">
              <a href={listing.url} target="_blank" rel="noopener noreferrer">
                View posting
                <ExternalLink />
              </a>
            </Button>
            <Button
              type="button"
              disabled={!draft}
              onClick={() => {
                if (!draft) return;
                const packet = applicationPacket(listing, draft);
                const email = listing.contactEmail ?? null;
                onApplicationRef.current?.({ status: "sent", summary: draft.summary, letter: draft.letter, packet, email });
                void navigator.clipboard.writeText(packet);
                handoff({ email, subject: applicationSubject(listing.title), body: draft.letter, url: listing.url });
              }}
            >
              <Send />
              {applicationStatus === "sent" ? "Send again" : "Send application"}
            </Button>
          </div>
        </motion.div>
      </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export function ResultSkeleton() {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="flex gap-4">
        <Skeleton className="size-14 rounded-full" />
        <div className="flex-1 space-y-2 py-1">
          <Skeleton className="h-4 w-4/5" />
          <Skeleton className="h-3 w-2/5" />
          <Skeleton className="h-5 w-3/5 rounded-full" />
        </div>
      </div>
      <Skeleton className="mt-4 h-14 w-full" />
      <Skeleton className="mt-3 h-16 w-full" />
    </div>
  );
}

function DraftList({ title, items, empty }: { title: string; items: string[]; empty: string }) {
  return (
    <div>
      <p className="text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase">{title}</p>
      {items.length === 0 ? (
        <p className="mt-1 text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-1 list-disc space-y-1 pl-4 leading-relaxed">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function ListingCard({
  listing,
  profile,
  remoteView = false,
  index = 0,
  active = false,
  onHover,
  applicationStatus = null,
  onApplication,
  ref,
}: {
  listing: RankedListing;
  profile: Profile;
  remoteView?: boolean;
  index?: number;
  active?: boolean;
  onHover?: (id: string | null) => void;
  applicationStatus?: "drafted" | "sent" | null;
  onApplication?: (draft: ApplicationDraft) => void;
  ref?: React.Ref<HTMLElement>;
}) {
  const [expanded, setExpanded] = useState(false);
  const [approveOpen, setApproveOpen] = useState(false);
  const src = SOURCE_STYLE[listing.source] ?? SOURCE_STYLE.demo;
  const posted = formatPosted(listing.postedAt);
  const distance = formatDistance(listing);

  return (
      <motion.article
        id={`result-${listing.id}`}
        layout
        ref={ref}
        onMouseEnter={() => onHover?.(listing.id)}
        onMouseLeave={() => onHover?.(null)}
        initial={{ opacity: 0, y: listing.isNew ? -14 : 12 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: 8, transition: { duration: 0.15 } }}
        transition={{ duration: 0.32, delay: Math.min(index, 12) * 0.035, ease: [0.22, 1, 0.36, 1] }}
        whileHover={{ y: -4 }}
        whileTap={{ scale: 0.99 }}
        className={cn(
          "group relative flex min-w-0 flex-col rounded-2xl border bg-card p-5 text-card-foreground",
          "scroll-mt-24 shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-[border-color,box-shadow] duration-200 hover:border-primary/40 hover:shadow-[0_16px_36px_rgba(29,78,216,0.12)]",
          "dark:shadow-none dark:hover:border-primary/50 dark:hover:shadow-[0_0_0_1px_rgba(29,78,216,0.45),0_16px_40px_rgba(0,0,0,0.45)]",
          active ? "border-primary ring-2 ring-primary" : listing.isNew ? "border-primary/40" : "border-border",
        )}
      >
        {listing.isNew && (
          <span className="absolute -top-2.5 right-4 rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold tracking-wider text-primary-foreground uppercase">
            New
          </span>
        )}

        <div className="flex items-start gap-4">
          <ScoreRing score={listing.score} />
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold leading-snug tracking-tight text-balance">{listing.title}</h3>
            <p className="mt-0.5 truncate text-sm text-muted-foreground">{listing.company}</p>
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <Badge>{listing.board ?? src.label}</Badge>
              {remoteView ? (
                <Badge>
                  {listing.workArrangement === "hybrid" ? <Building2 className="size-3" /> : <Globe className="size-3" />}
                  {listing.workArrangement === "hybrid" ? "Hybrid" : "Remote"}
                </Badge>
              ) : (
                <Badge title={listing.geoPrecision ? `Location precision: ${listing.geoPrecision}` : undefined}>
                  <MapPin className="size-3" />
                  <span className="tabular-nums">{distance}</span>
                </Badge>
              )}
              {listing.district && <Badge>{listing.district}</Badge>}
              {posted && <span className="text-[11px] text-muted-foreground">{posted}</span>}
            </div>
          </div>
        </div>

        {(listing.salary || listing.employmentType || remoteView) && (
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {listing.employmentType && (
              <span className="inline-flex items-center gap-1.5">
                <Clock className="size-3.5" />
                {listing.employmentType}
              </span>
            )}
            {listing.salary && (
              <span className="inline-flex items-center gap-1.5">
                <Banknote className="size-3.5" />
                {listing.salary}
              </span>
            )}
            {remoteView && (
              <span className="inline-flex items-center gap-1.5">
                {listing.workArrangement === "hybrid" ? <Building2 className="size-3.5" /> : <Globe className="size-3.5" />}
                {listing.workArrangement === "hybrid"
                  ? `Office: ${listing.location || "not specified"}`
                  : `Open to: ${listing.eligibleRegions || listing.location || "not specified"}`}
              </span>
            )}
          </div>
        )}

        <p className="mt-4 rounded-xl bg-muted px-3 py-2.5 text-sm leading-relaxed">
          <span className="font-medium">Why: </span>
          {listing.reason}
        </p>

        <motion.div
          initial={false}
          animate={{ height: expanded ? "auto" : "4.5rem" }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="mt-3 overflow-hidden"
        >
          <p className="text-sm leading-relaxed text-muted-foreground">{listing.description}</p>
        </motion.div>
        <div className="mt-1 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="cursor-pointer text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            {expanded ? "Show less" : "Show more"}
          </button>
          <span className="truncate text-xs text-muted-foreground">{listing.location}</span>
        </div>

        {listing.drafts && (
          <div className="mt-3 space-y-2">
            <DraftSection title="Cover letter" text={listing.drafts.coverLetter} />
            <DraftSection title="Application email" text={draftText(listing.drafts, "email") ?? ""} />
          </div>
        )}

        <div className="mt-4 flex items-center gap-2 border-t border-border pt-4">
          <Button asChild variant="outline" size="sm">
            <a href={listing.url} target="_blank" rel="noopener noreferrer">
              View posting
              <ExternalLink />
            </a>
          </Button>
          {applicationStatus === "sent" && <span className="text-xs font-medium text-primary">Sent</span>}
          {applicationStatus === "drafted" && <span className="mr-auto text-xs text-muted-foreground">Draft ready</span>}
          <Button type="button" variant="outline" size="sm" onClick={() => setApproveOpen(true)}>
            <Check />
            {applicationStatus === "sent" ? "Sent" : "Approve"}
          </Button>
        </div>
        <ApproveDialog
          listing={listing}
          profile={profile}
          open={approveOpen}
          applicationStatus={applicationStatus}
          onApplication={onApplication}
          onClose={() => setApproveOpen(false)}
        />
      </motion.article>
  );
}
