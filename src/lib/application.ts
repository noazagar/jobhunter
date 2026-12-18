import type { CvDraft } from "./types";

export interface ApplicationRecord {
  listingId: string;
  title: string;
  company: string;
  score: number | null;
  url: string;
  email: string | null;
  summary: string;
  letter: string;
  packet: string;
  status: "drafted" | "sent";
  via: "manual" | "auto";
  draftedAt: string;
  sentAt: string | null;
}

export function applicationPacket(
  job: { title: string; company: string },
  draft: Pick<CvDraft, "summary" | "highlights" | "also" | "leftOff" | "letter">,
): string {
  return [
    job.title,
    job.company,
    "",
    draft.summary,
    "",
    "Highlighted for this job",
    ...(draft.highlights.length ? draft.highlights.map((line) => `- ${line}`) : ["- (none)"]),
    "",
    "Also from your CV",
    ...(draft.also.length ? draft.also.map((line) => `- ${line}`) : ["- (none)"]),
    "",
    "Left off — not in your CV",
    ...(draft.leftOff.length ? draft.leftOff.map((line) => `- ${line}`) : ["- (none found)"]),
    "",
    draft.letter,
  ].join("\n");
}

export function applicationSubject(title: string): string {
  return `Application for ${title}`.slice(0, 120);
}

/** Opens the mail draft when there is an email, otherwise the posting. The full text should already be on the clipboard. */
export function handoff(opts: { email: string | null; subject: string; body: string; url: string }): "email" | "posting" {
  if (opts.email) {
    const body = opts.body.length > 1500 ? `${opts.body.slice(0, 1400)}\n\n[Full application copied to the clipboard.]` : opts.body;
    const href = `mailto:${opts.email}?subject=${encodeURIComponent(opts.subject)}&body=${encodeURIComponent(body)}`;
    const link = document.createElement("a");
    link.href = href;
    link.click();
    return "email";
  }
  if (opts.url) window.open(opts.url, "_blank", "noopener,noreferrer");
  return "posting";
}
