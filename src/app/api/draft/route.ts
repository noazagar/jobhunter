import { draftCv } from "@/lib/cv";
import type { Listing, Profile } from "@/lib/types";

export const maxDuration = 30;

function asListing(value: unknown): Listing | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  if (typeof v.title !== "string" || typeof v.company !== "string") return null;
  return {
    id: typeof v.id === "string" ? v.id : "draft",
    title: v.title.slice(0, 300),
    company: v.company.slice(0, 200),
    location: typeof v.location === "string" ? v.location.slice(0, 200) : "",
    url: typeof v.url === "string" ? v.url.slice(0, 500) : "",
    description: typeof v.description === "string" ? v.description.slice(0, 4000) : "",
    source: "demo",
    postedAt: null,
  };
}

function asProfile(value: unknown): Profile | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const str = (k: string) => (typeof v[k] === "string" ? v[k].trim().slice(0, 4000) : "");
  return {
    skills: str("skills"),
    availability: str("availability"),
    languages: str("languages"),
    desiredJob: str("desiredJob"),
    background: str("background"),
  };
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON." }, { status: 400 });
  }
  const b = body as { listing?: unknown; profile?: unknown };
  const listing = asListing(b.listing);
  const profile = asProfile(b.profile);
  if (!listing || !profile) return Response.json({ error: "Missing listing or profile." }, { status: 400 });
  const draft = await draftCv(listing, profile);
  return Response.json(draft);
}
