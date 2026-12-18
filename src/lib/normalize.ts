import type { Listing, Source } from "./types";

type Item = Record<string, unknown>;

const str = (v: unknown): string => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
const num = (v: unknown): number | undefined => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : undefined;
};
const firstEmail = (...vals: unknown[]): string | undefined => {
  for (const v of vals) {
    const list = Array.isArray(v) ? v : [v];
    for (const e of list) if (typeof e === "string" && /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(e)) return e;
  }
  return undefined;
};

export function stripHtml(html: string): string {
  return html
    .replace(/<\s*(br|\/p|\/li|\/h\d)\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&auml;/g, "ä")
    .replace(/&ouml;/g, "ö")
    .replace(/&uuml;/g, "ü")
    .replace(/&szlig;/g, "ß")
    .replace(/&[a-z]+;/gi, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

const clean = (s: string, max = 2000) => stripHtml(s).slice(0, max);

const REMOTE_BOARDS: Record<string, string> = {
  remoteok: "RemoteOK",
  weworkremotely: "We Work Remotely",
  remotive: "Remotive",
  himalayas: "Himalayas",
  jobicy: "Jobicy",
  arbeitnow: "Arbeitnow",
  relomote: "Relomote",
};

const REMOTE_RE = /\b(remote|home[- ]?office|work from home|wfh|telearbeit|ortsunabh[äa]ngig|telework|100\s?% remote)\b/i;
const HYBRID_RE = /\bhybrid\b/i;

/** Explicit flags from the source win; otherwise read the arrangement from title/location/description. */
export function detectWorkArrangement(l: Pick<Listing, "title" | "location" | "description">): "remote" | "hybrid" | undefined {
  const head = `${l.title} ${l.location}`;
  if (REMOTE_RE.test(head)) return HYBRID_RE.test(head) ? "hybrid" : "remote";
  if (HYBRID_RE.test(head)) return "hybrid";
  if (REMOTE_RE.test(l.description)) return HYBRID_RE.test(l.description) ? "hybrid" : "remote";
  return undefined;
}

const MAPPERS: Record<Exclude<Source, "demo">, (it: Item) => Omit<Listing, "id" | "source"> | null> = {
  indeed: (it) => ({
    title: str(it.positionName),
    company: str(it.company),
    location: str(it.location),
    url: str(it.url),
    description: clean(str(it.description)),
    postedAt: str(it.postingDateParsed) || str(it.postedAt) || null,
    salary: str(it.salary) || undefined,
    employmentType: Array.isArray(it.jobType) ? it.jobType.join(", ") : undefined,
  }),
  linkedin: (it) => ({
    title: str(it.title),
    company: str(it.companyName),
    location: str(it.location),
    url: str(it.link),
    description: clean(str(it.descriptionText) || str(it.descriptionHtml)),
    postedAt: str(it.postedAt) || null,
    salary: str(it.salary) || undefined,
    employmentType: str(it.employmentType) || undefined,
    workArrangement: linkedinArrangement(it),
  }),
  karriere: (it) => ({
    title: str(it.title),
    company: str(it.company),
    location: str(it.location),
    url: str(it.url),
    description: clean(str(it.description) || str(it.summary)),
    postedAt: str(it.postedDate) || null,
    salary: str(it.salaryText) || undefined,
    employmentType: str(it.employmentType) || undefined,
    contactEmail: firstEmail(it.contactEmail, it.extractedEmails),
    workArrangement: /hybrid/i.test(str(it.workModel)) ? "hybrid" : it.isRemote ? "remote" : undefined,
  }),
  willhaben: (it) => ({
    title: str(it.title),
    company: str(it.company),
    location: str(it.location),
    address: str(it.companyAddress) || undefined,
    url: str(it.portalUrl) || str(it.applyUrl),
    description: clean(str(it.description) || str(it.summary)),
    postedAt: str(it.postedAt) || str(it.postedDate) || null,
    salary: str(it.salaryText) || undefined,
    employmentType: Array.isArray(it.employmentModes) ? it.employmentModes.join(", ") : undefined,
    contactEmail: firstEmail(it.contactEmail, it.extractedEmails),
    workArrangement: it.remoteWorkPossible ? "hybrid" : undefined,
  }),
  remote: (it) => {
    const countries = Array.isArray(it.applicantCountries) ? it.applicantCountries.map(str).filter(Boolean) : [];
    const salary = it.salary as { currency?: string; min?: number; max?: number; unit?: string } | null;
    const salaryRange =
      salary?.min != null
        ? `${salary.currency ?? ""} ${salary.min.toLocaleString("en")}${salary.max ? `–${salary.max.toLocaleString("en")}` : ""}${salary.unit ? ` / ${salary.unit.toLowerCase()}` : ""}`.trim()
        : undefined;
    return {
      title: str(it.title),
      company: str(it.companyName),
      location: str(it.location) || "Remote",
      url: str(it.url) || str(it.applyUrl),
      description: clean(str(it.descriptionText) || str(it.description)),
      postedAt: str(it.postedDate) || null,
      salary: str(it.salaryText) || salaryRange,
      employmentType: Array.isArray(it.employmentType)
        ? it.employmentType.map((t) => str(t).replace(/_/g, "-").toLowerCase()).join(", ")
        : undefined,
      workArrangement: it.workArrangement === "hybrid" ? "hybrid" : "remote",
      eligibleRegions: countries.length ? countries.join(", ") : str(it.location) || "Anywhere",
      board: REMOTE_BOARDS[str(it.source)] ?? (str(it.source) || undefined),
      contactEmail: firstEmail(it.contactEmail),
    };
  },
  ams: (it) => ({
    title: str(it.title),
    company: str(it.employer),
    location: [str(it.postalCode), str(it.location)].filter(Boolean).join(" "),
    address: [str(it.street), str(it.postalCode), str(it.region)].filter(Boolean).join(", ") || undefined,
    url: str(it.externalUrl) || str(it.portalUrl),
    description: clean(str(it.description) || str(it.employerDescription)),
    postedAt: str(it.publishedDate) || null,
    lat: num(it.lat),
    lng: num(it.lng),
    salary: str(it.salary) || undefined,
    employmentType: it.isPartTime ? "Part-time" : it.isFullTime ? "Full-time" : undefined,
    contactEmail: firstEmail(it.extractedEmails),
  }),
};

function linkedinArrangement(it: Item): "remote" | "hybrid" | undefined {
  const types = Array.isArray(it.workplaceTypes) ? it.workplaceTypes.map((t) => str(t).toLowerCase()).join(" ") : "";
  if (types.includes("hybrid")) return "hybrid";
  if (types.includes("remote") || it.workRemoteAllowed === true) return "remote";
  return undefined;
}

/** Canonical URL used for dedupe: drops tracking query strings except the ones that identify the job. */
export function canonicalUrl(raw: string): string {
  try {
    const u = new URL(raw);
    const keep = ["jk", "id", "jobId"];
    const params = new URLSearchParams();
    for (const k of keep) {
      const v = u.searchParams.get(k);
      if (v) params.set(k, v);
    }
    const host = u.hostname.replace(/^(www|[a-z]{2})\.linkedin\.com$/, "linkedin.com").replace(/^www\./, "");
    const qs = params.toString();
    return `${host}${u.pathname.replace(/\/$/, "")}${qs ? `?${qs}` : ""}`.toLowerCase();
  } catch {
    return raw.trim().toLowerCase();
  }
}

function hashId(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

export function normalize(source: Exclude<Source, "demo">, items: Item[]): Listing[] {
  const out: Listing[] = [];
  for (const it of items) {
    if (!it || typeof it !== "object" || "error" in it) continue;
    const base = MAPPERS[source](it);
    if (!base || !base.title || !base.url) continue;
    out.push({
      ...base,
      workArrangement: base.workArrangement ?? detectWorkArrangement(base),
      company: base.company || "Unknown company",
      source,
      id: `${source}-${hashId(canonicalUrl(base.url))}`,
    });
  }
  return out;
}

/** Dedupe by canonical URL, then by title+company (same job cross-posted on several boards). */
export function dedupe(listings: Listing[]): Listing[] {
  const seenUrl = new Set<string>();
  const seenKey = new Set<string>();
  const out: Listing[] = [];
  for (const l of listings) {
    const u = canonicalUrl(l.url);
    const k = `${l.title}|${l.company}`.toLowerCase().replace(/\(m\/w\/d\)|\(w\/m\/d\)|\(m\/w\/x\)|\(all genders\)|[^a-z0-9äöüß|]/g, "");
    if (seenUrl.has(u) || seenKey.has(k)) continue;
    seenUrl.add(u);
    seenKey.add(k);
    out.push(l);
  }
  return out;
}
