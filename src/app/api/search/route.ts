import { MAX_EXTRA_COUNTRIES } from "@/lib/countries";
import { isHiddenCategory } from "@/lib/hidden";
import { runSearch, UserFacingError } from "@/lib/pipeline";
import type { SearchEvent, SearchRequest } from "@/lib/types";

export const maxDuration = 300;

function parseRequest(body: unknown): SearchRequest | string {
  if (!body || typeof body !== "object") return "Invalid request body.";
  const b = body as Record<string, unknown>;
  const place = typeof b.place === "string" ? b.place.trim() : "";
  const radiusKm = Number(b.radiusKm);
  const p = (b.profile ?? {}) as Record<string, unknown>;
  const r = (b.remote ?? {}) as Record<string, unknown>;
  const mode = b.mode === "remote" ? "remote" : "nearby";
  const code = (v: unknown) => (typeof v === "string" && /^[a-z]{2}$/i.test(v) ? v.toLowerCase() : null);
  const homeCountry = code(r.homeCountry) ?? "at";
  const extraCountries = (Array.isArray(r.extraCountries) ? r.extraCountries : [])
    .map(code)
    .filter((c): c is string => !!c && c !== homeCountry)
    .slice(0, MAX_EXTRA_COUNTRIES);

  const o = b.origin as { lat?: unknown; lng?: unknown } | null;
  const lat = Number(o?.lat);
  const lng = Number(o?.lng);
  const origin =
    Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;

  if (mode === "nearby" && !place && !origin) return "Enter a city or use your location.";
  if (mode === "nearby" && (!Number.isFinite(radiusKm) || radiusKm < 0.5 || radiusKm > 100))
    return "Radius must be between 0.5 and 100 km.";
  const str = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 500) : "");
  return {
    mode,
    remote: {
      homeCountry,
      extraCountries,
      anywhere: r.anywhere === true,
      maxJobs: r.maxJobs === 10 || r.maxJobs === 25 || r.maxJobs === 50 ? r.maxJobs : 25,
    },
    place: place.slice(0, 200),
    radiusKm: Number.isFinite(radiusKm) ? radiusKm : 10,
    origin,
    keywords: str(b.keywords).slice(0, 240),
    watch: b.watch === true,
    profile: {
      skills: str(p.skills),
      availability: str(p.availability),
      languages: str(p.languages),
      desiredJob: str(p.desiredJob),
      background: typeof p.background === "string" ? p.background.trim().slice(0, 4000) : "",
    },
    hidden: parseHidden(b.hidden),
  };
}

function parseHidden(value: unknown): SearchRequest["hidden"] {
  if (!value || typeof value !== "object") return undefined;
  const h = value as Record<string, unknown>;
  const categories = Array.isArray(h.categories)
    ? h.categories.filter((c): c is string => typeof c === "string" && isHiddenCategory(c)).slice(0, 9)
    : [];
  return { enabled: h.enabled === true, categories };
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON." }, { status: 400 });
  }
  const parsed = parseRequest(body);
  if (typeof parsed === "string") return Response.json({ error: parsed }, { status: 400 });

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (event: SearchEvent) => controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      try {
        const data = await runSearch(parsed, emit);
        emit({ type: "result", data });
      } catch (err) {
        if (err instanceof UserFacingError) {
          emit({ type: "error", message: err.message });
        } else {
          console.error("[search] failed", err);
          emit({ type: "error", message: "Something went wrong while searching. Please try again." });
        }
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
