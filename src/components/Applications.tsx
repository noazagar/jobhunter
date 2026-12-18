"use client";

import { Button } from "@/components/ui/button";
import { handoff, applicationSubject, type ApplicationRecord } from "@/lib/application";
import { Copy, ExternalLink, Mail } from "lucide-react";
import { useState } from "react";

export default function Applications({ items }: { items: ApplicationRecord[] }) {
  const [copied, setCopied] = useState<string | null>(null);
  if (!items.length) return null;
  const sent = items.filter((item) => item.status === "sent").length;

  return (
    <section className="mt-8 rounded-2xl border border-border bg-card/90 p-4 shadow-[0_18px_50px_rgb(29_78_216_/_0.06)] ring-1 ring-primary/10 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Applications</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {sent} sent · {items.length - sent} drafted. Open mail hands the letter to your email app. A job board still has its own submit button.
          </p>
        </div>
      </div>
      <ul className="mt-4 space-y-3">
        {items.map((item) => (
          <li key={item.listingId} className="rounded-xl border border-border bg-background px-3 py-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-medium">{item.title}</p>
                <p className="text-xs text-muted-foreground">
                  {item.company}
                  {item.score != null ? ` · ${item.score}` : ""}
                  {item.via === "auto" ? " · auto" : ""}
                </p>
              </div>
              <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                {item.status === "sent" ? "Sent" : "Drafted"}
              </span>
            </div>
            <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-muted-foreground">{item.letter}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  void navigator.clipboard.writeText(item.packet).then(() => {
                    setCopied(item.listingId);
                    window.setTimeout(() => setCopied((id) => (id === item.listingId ? null : id)), 1400);
                  });
                }}
              >
                <Copy />
                {copied === item.listingId ? "Copied" : "Copy"}
              </Button>
              {item.email ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    void navigator.clipboard.writeText(item.packet);
                    handoff({ email: item.email, subject: applicationSubject(item.title), body: item.letter, url: item.url });
                  }}
                >
                  <Mail />
                  Open mail
                </Button>
              ) : null}
              {item.url ? (
                <Button asChild size="sm" variant="outline">
                  <a href={item.url} target="_blank" rel="noopener noreferrer">
                    Open posting
                    <ExternalLink />
                  </a>
                </Button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
