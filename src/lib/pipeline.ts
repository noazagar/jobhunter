import sample from "@/data/sample-listings.json";
import type { SearchContext } from "@/config/actors";
import { collectListings, getApify } from "./apify";
import { flushGeocache, geocode, haversineKm, type LatLng } from "./geo";
import { heuristicScore } from "./heuristic";
import { locateListings } from "./locate";
import { dedupe } from "./normalize";
import { writeJson } from "./store";
import type { Listing, RankedListing, SearchEvent, SearchRequest, SearchResult, SourceStat } from "./types";
import { mentionsVienna, VIENNA_CENTER } from "./vienna";

type Emit = (event: SearchEvent) => void;

export const isDemoMode = () => process.env.DEMO_MODE === "true";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const EN_CITY: Record<string, string> = {
  Wien: "Vienna",
  München: "Munich",
  Köln: "Cologne",
  Nürnberg: "Nuremberg",
  Praha: "Prague",
  Warszawa: "Warsaw",
  Kraków: "Krakow",
  Roma: "Rome",
  Milano: "Milan",
  Napoli: "Naples",
  Lisboa: "Lisbon",
  Bruxelles: "Brussels",
  "Bruxelles - Brussel": "Brussels",
  København: "Copenhagen",
  Zürich: "Zurich",
  Genève: "Geneva",
  Athína: "Athens",
};

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });

interface ResolvedPlace {
  center: LatLng | null;
  ctx: SearchContext | null;
}

async function resolvePlace(req: SearchRequest, keywords: string): Promise<ResolvedPlace> {
  const hit = await geocode(req.place);
  if (hit?.countryCode) {
    const city = hit.city ?? hit.state ?? req.place;
    return {
      center: { lat: hit.lat, lng: hit.lng },
      ctx: {
        keywords,
        city,
        cityEn: EN_CITY[city] ?? city,
        countryCode: hit.countryCode,
        countryEn: regionNames.of(hit.countryCode.toUpperCase()) ?? hit.countryCode,
        state: hit.state,
        radiusKm: req.radiusKm,
      },
    };
  }
  if (mentionsVienna(req.place)) {
    return {
      center: VIENNA_CENTER,
      ctx: { keywords, city: "Wien", cityEn: "Vienna", countryCode: "at", countryEn: "Austria", state: "Wien", radiusKm: req.radiusKm },
    };
  }
  return { center: null, ctx: null };
}

const KEYWORD_STOP = /\b(i|im|i'm|want|looking|for|a|an|the|job|jobs|ideally|or|and|some|any|work|stelle|suche|ich|eine?n?)\b/gi;

export function deriveKeywords(desiredJob: string): string {
  const words = desiredJob.replace(/[()/,;:.]/g, " ").replace(KEYWORD_STOP, " ").split(/\s+/).filter(Boolean);
  return words.slice(0, 3).join(" ") || "Teilzeit";
}

function sourceProgress(stats: SourceStat[]): string {
  return stats.map((s) => `${s.label} ${s.count < 0 ? "…" : s.error ? "✕" : `✓${s.count}`}`).join(" · ");
}

export async function runSearch(req: SearchRequest, emit: Emit): Promise<SearchResult> {
  const warnings: string[] = [];
  const demo = isDemoMode();
  const keywords = req.keywords.trim() || deriveKeywords(req.profile.desiredJob);

  // 1. COLLECT
  emit({ type: "step", step: "collecting", status: "running", message: `Locating ${req.place}…` });
  const place = await resolvePlace(req, keywords);
  let center = place.center;
  let sources: SourceStat[] = [];
  let listings: Listing[] = [];
  let usedDemoData = false;

  const fallBackToDemo = (reason?: string) => {
    usedDemoData = true;
    listings = sample as Listing[];
    sources = [{ key: "demo", label: "Demo data", count: listings.length }];
    if (reason) warnings.push(reason);
    if (!center || haversineKm(center, VIENNA_CENTER) > 60) {
      if (center) warnings.push("Demo listings are around Vienna, so distances are measured from Vienna's centre.");
      center = VIENNA_CENTER;
    }
  };

  if (demo) {
    fallBackToDemo();
    await sleep(700);
  } else if (!getApify()) {
    fallBackToDemo("APIFY_TOKEN is not set, so demo listings are shown instead of live data.");
  } else if (!place.ctx) {
    emit({ type: "step", step: "collecting", status: "error", message: "Place not found" });
    throw new UserFacingError(`Couldn't find "${req.place}". Try a city name or a full address.`);
  } else {
    emit({ type: "step", step: "collecting", status: "running", message: `Searching "${keywords}" near ${place.ctx.city}…` });
    const res = await collectListings(place.ctx, (stats) =>
      emit({ type: "step", step: "collecting", status: "running", message: sourceProgress(stats) }),
    );
    sources = res.sources;
    listings = dedupe(res.listings);
    const failed = sources.filter((s) => s.error).map((s) => s.label);
    if (failed.length) warnings.push(`Some sources were unavailable this time: ${failed.join(", ")}.`);
    if (!listings.length) fallBackToDemo("No live listings came back for this search, so demo listings are shown instead.");
  }
  emit({ type: "step", step: "collecting", status: "done", message: `${listings.length} unique listings` });

  // 2. FILTER BY RADIUS
  const countryCode = usedDemoData ? "at" : (place.ctx?.countryCode ?? null);
  emit({ type: "step", step: "filtering", status: "running", message: `Locating listings within ${req.radiusKm} km…` });
  const origin = center ?? VIENNA_CENTER;
  const located = await locateListings(
    listings,
    usedDemoData ? null : place.ctx,
    origin,
    (msg) => emit({ type: "step", step: "filtering", status: "running", message: msg }),
  );
  const unlocated = located.filter((x) => !x.point).length;
  const nearby = located
    .filter((x) => x.point)
    .map((x) => ({ ...x, distanceKm: haversineKm(origin, x.point!) }))
    .filter((x) => x.distanceKm <= req.radiusKm);
  const outside = located.length - unlocated - nearby.length;
  if (unlocated) warnings.push(`${unlocated} listings couldn't be located and were left out.`);
  if (demo) await sleep(400);
  emit({
    type: "step",
    step: "filtering",
    status: "done",
    message: `${nearby.length} within ${req.radiusKm} km · ${outside} further away`,
  });

  // 3. MATCH
  emit({ type: "step", step: "matching", status: "running", message: "Scoring against your profile…" });
  const ranked: RankedListing[] = nearby
    .map(({ listing, distanceKm, precision, district }) => ({
      ...listing,
      distanceKm,
      geoPrecision: precision,
      district,
      ...heuristicScore(listing, req.profile),
      isNew: false,
    }))
    .sort((a, b) => b.score - a.score);
  if (demo) await sleep(500);
  emit({ type: "step", step: "matching", status: "done", message: `${ranked.length} listings ranked` });

  // 4. DRAFT
  emit({ type: "step", step: "drafting", status: "running", message: "Preparing applications…" });
  emit({ type: "step", step: "drafting", status: "done", message: "Drafts coming in step 5" });

  const result: SearchResult = {
    place: req.place,
    center: origin,
    countryCode,
    radiusKm: req.radiusKm,
    listings: ranked,
    sources,
    stats: {
      collected: listings.length,
      withinRadius: nearby.length,
      dropped: listings.length - nearby.length,
      newCount: 0,
    },
    usedDemoData,
    warnings,
    finishedAt: new Date().toISOString(),
  };
  await Promise.all([writeJson("results.json", result), flushGeocache()]);
  return result;
}

export class UserFacingError extends Error {}
