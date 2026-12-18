"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { applicationSubject, handoff } from "@/lib/application";
import type { ApplicationDraft } from "@/components/ListingCard";
import { speculativeEmail } from "@/lib/hidden";
import type { HiddenBusiness, Profile } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Check, Copy, Mail, Pencil, Send } from "lucide-react";
import { useState } from "react";

export default function HiddenCard({
  business,
  profile,
  active,
  onHover,
  onApplication,
}: {
  business: HiddenBusiness;
  profile: Profile;
  active?: boolean;
  onHover?: (id: string | null) => void;
  onApplication?: (draft: ApplicationDraft) => void;
}) {
  const [phase, setPhase] = useState<"idle" | "draft" | "approved">("idle");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [copied, setCopied] = useState(false);
  const explicit = business.hiringSignal === "explicit";

  function draft() {
    const email = speculativeEmail(business, profile);
    setSubject(email.subject);
    setBody(email.body);
    setPhase("draft");
    setCopied(false);
  }

  async function copy() {
    const text = `Subject: ${subject}\n\n${body}`;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  const mailto = business.contactEmail
    ? `mailto:${business.contactEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
    : null;

  return (
    <article
      id={`result-${business.id}`}
      onMouseEnter={() => onHover?.(business.id)}
      onMouseLeave={() => onHover?.(null)}
      className={cn(
        "scroll-mt-24 rounded-2xl border border-dashed bg-card p-5 text-card-foreground shadow-[0_1px_2px_rgba(0,0,0,0.04)] transition-[border-color,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-[0_16px_36px_rgba(29,78,216,0.12)] motion-reduce:transform-none",
        active ? "border-primary ring-2 ring-primary" : "border-foreground/20",
      )}
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge className="border-transparent bg-foreground text-background">Not posted anywhere</Badge>
        <Badge>Fictional sample</Badge>
        <Badge className={explicit ? "border-emerald-700/30 text-emerald-800 dark:text-emerald-300" : "border-amber-700/30 text-amber-800 dark:text-amber-300"}>
          {explicit ? "Explicit" : "Likely"} · {business.confidence}%
        </Badge>
      </div>
      <h3 className="mt-3 font-semibold tracking-tight">{business.name}</h3>
      <p className="mt-0.5 text-sm text-muted-foreground">
        {business.category} · {business.distanceKm.toFixed(1)} km · {business.address}
      </p>
      <p className="mt-3 text-sm leading-relaxed">{business.evidence}</p>
      <p className="mt-1 text-sm text-muted-foreground">{business.roleFit}</p>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>{business.contactEmail ?? "No email found"}</span>
        {business.contactUrl && (
          <a className="underline-offset-2 hover:underline" href={business.contactUrl} target="_blank" rel="noopener noreferrer">
            Contact page
          </a>
        )}
        {business.website && (
          <a className="underline-offset-2 hover:underline" href={business.website} target="_blank" rel="noopener noreferrer">
            Website
          </a>
        )}
      </div>

      <div className="mt-4 flex items-center gap-2 border-t border-border pt-4">
        <Button type="button" variant="outline" size="sm" onClick={draft}>
          <Pencil />
          Draft application
        </Button>
      </div>

      {phase !== "idle" && (
        <div className="mt-3 space-y-2">
          <p className="text-xs leading-relaxed text-muted-foreground">
            Review this before you approve. It only repeats your profile and the note above. Send files it and opens the mail draft when there is an email.
          </p>
          <input
            aria-label="Email subject"
            value={subject}
            onChange={(e) => {
              setSubject(e.target.value);
              setPhase("draft");
            }}
            className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none focus:border-primary"
          />
          <textarea
            aria-label="Email body"
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              setPhase("draft");
            }}
            rows={10}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm leading-relaxed outline-none focus:border-primary"
          />
          {phase !== "approved" ? (
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setPhase("approved");
                onApplication?.({
                  status: "drafted",
                  summary: subject,
                  letter: body,
                  packet: `Subject: ${subject}\n\n${body}`,
                  email: business.contactEmail,
                });
              }}
            >
              <Check />
              Approve
            </Button>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => void copy()}>
                <Copy />
                {copied ? "Copied" : "Copy text"}
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  const packet = `Subject: ${subject}\n\n${body}`;
                  onApplication?.({
                    status: "sent",
                    summary: subject,
                    letter: body,
                    packet,
                    email: business.contactEmail,
                  });
                  void navigator.clipboard.writeText(packet);
                  handoff({
                    email: business.contactEmail,
                    subject: subject || applicationSubject(business.name),
                    body,
                    url: business.contactUrl || business.website || "",
                  });
                }}
              >
                <Send />
                Send application
              </Button>
              {mailto ? (
                <Button asChild size="sm" variant="outline">
                  <a href={mailto}>
                    <Mail />
                    Open mail draft
                  </a>
                </Button>
              ) : (
                <span className="text-xs text-muted-foreground">No email was found, so send copies the letter only.</span>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
