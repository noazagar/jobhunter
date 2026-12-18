import sampleNearby from "@/data/sample-listings.json";
import sampleRemote from "@/data/sample-remote.json";
import { nearbyRuns, remoteRuns, type RemoteContext, type SearchContext } from "@/config/actors";
import { collectListings, getApify } from "./apify";
import { countryName, countryNameDe } from "./countries";
import { flushGeocache, geocode, haversineKm, type LatLng } from "./geo";
import { heuristicScore } from "./heuristic";
import { locateListings } from "./locate";
import { dedupe } from "./normalize";
import { writeJson } from "./store";
import type {
  GeoPrecision,
  Listing,
  RankedListing,
  SearchEvent,
  SearchRequest,
  SearchResult,
  SourceStat,
} from "./types";
import { mentionsVienna, VIENNA_CENTER } from "./vienna";

type Emit = (event: SearchEvent) => void;

export class UserFacingError extends Error {}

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

const KEYWORD_STOP = /\b(i|im|i'm|want|looking|for|a|an|the|job|jobs|ideally|or|and|some|any|work|stelle|suche|ich|eine?n?)\b/gi;

export function deriveKeywords(desiredJob: string): string {
  const words = desiredJob.replace(/[()/,;:.]/g, " ").replace(KEYWORD_STOP, " ").split(/\s+/).filter(Boolean);
  return words.slice(0, 3).join(" ") || "Teilzeit";
}

function sourceProgress(stats: SourceStat[]): string {
  return stats.map((s) => `${s.label} ${s.count < 0 ? "…" : s.error ? "✕" : `✓${s.count}`}`).join(" · ");
}

interface Kept {
  listing: Listing;
  distanceKm: number | null;
  precision: GeoPrecision | null;
  district?: string;
}

/** What the mode-specific collect + filter stages hand to the shared matching/drafting stages. */
interface Stage {
  label: string;
  center: LatLng | null;
  countryCode: string | null;
  collected: number;
  kept: Kept[];
  sources: SourceStat[];
  usedDemoData: boolean;
}

interface StageCtx {
  req: SearchRequest;
  keywords: string;
  demo: boolean;
  warnings: string[];
  emit: Emit;
}

/** Collects live listings, or demo listings when demo mode is on / no token / nothing came back. */
async function collect(
  c: StageCtx,
  runs: () => ReturnType<typeof nearbyRuns>,
  demoListings: Listing[],
): Promise<{ listings: Listing[]; sources: SourceStat[]; usedDemoData: boolean }> {
  const demoResult = (reason?: string) => {
    if (reason) c.warnings.push(reason);
    return { listings: demoListings, sources: [{ key: "demo" as const, label: "Demo data", count: demoListings.length }], usedDemoData: true };
  };
  if (c.demo) {
    await sleep(700);
    return demoResult();
  }
  if (!getApify()) return demoResult("APIFY_TOKEN is not set, so demo listings are shown instead of live data.");

  const res = await collectListings(runs(), (stats) =>
    c.emit({ type: "step", step: "collecting", status: "running", message: sourceProgress(stats) }),
  );
  const failed = res.sources.filter((s) => s.error).map((s) => s.label);
  if (failed.length) c.warnings.push(`Some sources were unavailable this time: ${failed.join(", ")}.`);
  const listings = dedupe(res.listings);
  if (!listings.length) return demoResult("No live listings came back for this search, so demo listings are shown instead.");
  return { listings, sources: res.sources, usedDemoData: false };
}

// ---------------------------------------------------------------------------------------------
// Nearby: place + radius
// ---------------------------------------------------------------------------------------------

async function resolvePlace(req: SearchRequest, keywords: string): Promise<{ center: LatLng | null; ctx: SearchContext | null }> {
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
        countryEn: countryName(hit.countryCode),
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

async function nearbyStage(c: StageCtx): Promise<Stage> {
  const { req, emit } = c;
  emit({ type: "step", step: "collecting", status: "running", message: `Locating ${req.place}…` });
  const place = await resolvePlace(req, c.keywords);
  if (!place.ctx && !c.demo && getApify()) {
    emit({ type: "step", step: "collecting", status: "error", message: "Place not found" });
    throw new UserFacingError(`Couldn't find "${req.place}". Try a city name or a full address.`);
  }
  if (place.ctx) emit({ type: "step", step: "collecting", status: "running", message: `Searching "${c.keywords}" near ${place.ctx.city}…` });

  const { listings, sources, usedDemoData } = await collect(c, () => nearbyRuns(place.ctx!), sampleNearby as Listing[]);
  emit({ type: "step", step: "collecting", status: "done", message: `${listings.length} unique listings` });

  let center = place.center;
  if (usedDemoData && (!center || haversineKm(center, VIENNA_CENTER) > 60)) {
    if (center) c.warnings.push("Demo listings are around Vienna, so distances are measured from Vienna's centre.");
    center = VIENNA_CENTER;
  }
  const origin = center ?? VIENNA_CENTER;

  emit({ type: "step", step: "filtering", status: "running", message: `Locating listings within ${req.radiusKm} km…` });
  const located = await locateListings(listings, usedDemoData ? null : place.ctx, origin, (msg) =>
    emit({ type: "step", step: "filtering", status: "running", message: msg }),
  );
  const unlocated = located.filter((x) => !x.point).length;
  const kept = located
    .filter((x) => x.point)
    .map((x) => ({ ...x, distanceKm: haversineKm(origin, x.point!) }))
    .filter((x) => x.distanceKm <= req.radiusKm);
  const outside = located.length - unlocated - kept.length;
  if (unlocated) c.warnings.push(`${unlocated} listings couldn't be located and were left out.`);
  if (c.demo) await sleep(400);
  emit({ type: "step", step: "filtering", status: "done", message: `${kept.length} within ${req.radiusKm} km · ${outside} further away` });

  return {
    label: req.place,
    center: origin,
    countryCode: usedDemoData ? "at" : (place.ctx?.countryCode ?? null),
    collected: listings.length,
    kept,
    sources,
    usedDemoData,
  };
}

// ---------------------------------------------------------------------------------------------
// Remote: home country + optional extra countries, or anywhere
// ---------------------------------------------------------------------------------------------

const EUROPE = new Set([
  "at", "de", "ch", "it", "si", "hu", "cz", "sk", "hr", "pl", "nl", "be", "lu", "fr", "es", "pt", "ie",
  "gb", "dk", "se", "no", "fi", "ee", "lv", "lt", "ro", "bg", "gr", "cy", "mt",
]);
const ANYWHERE_RE = /\b(anywhere|worldwide|global|international|weltweit)\b/i;

/** Can someone living in one of `codes` apply? Unknown regions are given the benefit of the doubt. */
function eligible(regions: string | undefined, codes: string[]): boolean {
  const r = (regions ?? "").toLowerCase();
  if (!r.replace(/\bremote\b|homeoffice|[^a-z]/g, "")) return true;
  if (ANYWHERE_RE.test(r) && !/\bonly\b/.test(r)) return true;
  if (codes.some((c) => EUROPE.has(c)) && /\b(europe|european|eu|emea|cet|dach|europa)\b/i.test(r)) return true;
  if (/\bdach\b/i.test(r) && codes.some((c) => ["de", "at", "ch"].includes(c))) return true;
  return codes.some((c) => r.includes(countryName(c).toLowerCase()) || r.includes(countryNameDe(c).toLowerCase()));
}

const TITLE_US_RE = /\b(US|USA|U\.S\.)\b|united states|north america/i;
const TITLE_REGION_RE: [RegExp, string[]][] = [
  [/\b(US|USA|U\.S\.)\b/, ["us"]],
  [/united states/i, ["us"]],
  [/north america/i, ["us", "ca"]],
  [/\bcanada\b/i, ["ca"]],
  [/\b(UK|united kingdom)\b/, ["gb"]],
  [/\b(latam|latin america|apac|india|philippines)\b/i, []],
];

/** Titles like "Support Rep (US-REMOTE)" restrict who can apply even when the board says "Anywhere". */
function titleExcludes(title: string, codes: string[]): boolean {
  const hits = TITLE_REGION_RE.filter(([re]) => re.test(title));
  if (!hits.length || (TITLE_US_RE.test(title) && codes.includes("us"))) return false;
  return !hits.some(([, allowed]) => allowed.some((c) => codes.includes(c)));
}

/** Staffing agencies post dozens of near-identical remote ads; keep only the best few per company. */
const MAX_PER_COMPANY = 3;

function remoteContext(req: SearchRequest, keywords: string): RemoteContext {
  const codes = [...new Set([req.remote.homeCountry, ...req.remote.extraCountries])].filter(Boolean);
  const skillKeywords = req.profile.skills
    .split(/[,;\n]/)
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length > 1)
    .slice(0, 6);
  return {
    keywords,
    skillKeywords,
    countries: codes.map((code) => ({ code, name: countryName(code) })),
    anywhere: req.remote.anywhere,
  };
}

async function remoteStage(c: StageCtx): Promise<Stage> {
  const { req, emit } = c;
  const ctx = remoteContext(req, c.keywords);
  const codes = ctx.countries.map((x) => x.code);
  const label = ctx.anywhere ? "Remote · anywhere" : `Remote · ${ctx.countries.map((x) => x.name).join(", ")}`;

  emit({ type: "step", step: "collecting", status: "running", message: "Searching remote job boards…" });
  const { listings, sources, usedDemoData } = await collect(c, () => remoteRuns(ctx), sampleRemote as Listing[]);
  emit({ type: "step", step: "collecting", status: "done", message: `${listings.length} unique listings` });

  emit({ type: "step", step: "filtering", status: "running", message: "Checking remote setup and where you can apply from…" });
  let onSite = 0;
  let notEligible = 0;
  const kept: Kept[] = [];
  for (const l of listings) {
    if (!l.workArrangement) {
      onSite++;
      continue;
    }
    // LinkedIn/karriere runs are already per country; only aggregated boards carry explicit eligibility.
    if (!ctx.anywhere && (!eligible(l.eligibleRegions, codes) || titleExcludes(l.title, codes))) {
      notEligible++;
      continue;
    }
    kept.push({ listing: l, distanceKm: null, precision: null });
  }
  if (c.demo) await sleep(400);
  const dropped = [onSite && `${onSite} not remote`, notEligible && `${notEligible} not open to your countries`].filter(Boolean);
  emit({
    type: "step",
    step: "filtering",
    status: "done",
    message: `${kept.length} remote jobs${dropped.length ? ` · ${dropped.join(" · ")}` : ""}`,
  });

  return { label, center: null, countryCode: req.remote.homeCountry, collected: listings.length, kept, sources, usedDemoData };
}

// ---------------------------------------------------------------------------------------------

export async function runSearch(req: SearchRequest, emit: Emit): Promise<SearchResult> {
  const c: StageCtx = {
    req,
    emit,
    demo: isDemoMode(),
    warnings: [],
    keywords: req.keywords.trim() || deriveKeywords(req.profile.desiredJob),
  };
  const stage = req.mode === "remote" ? await remoteStage(c) : await nearbyStage(c);

  // 3. MATCH
  emit({ type: "step", step: "matching", status: "running", message: "Scoring against your profile…" });
  let ranked: RankedListing[] = stage.kept
    .map(({ listing, distanceKm, precision, district }) => {
      const h = heuristicScore(listing, req.profile);
      // In remote mode a hybrid job still needs office days, so it ranks below fully remote ones.
      const score = req.mode === "remote" && listing.workArrangement === "hybrid" ? Math.max(5, h.score - 10) : h.score;
      return { ...listing, distanceKm, geoPrecision: precision, district, score, reason: h.reason, isNew: false };
    })
    .sort((a, b) => b.score - a.score);
  let hidden = 0;
  if (req.mode === "remote") {
    const perCompany = new Map<string, number>();
    ranked = ranked.filter((l) => {
      const key = l.company.trim().toLowerCase();
      const n = (perCompany.get(key) ?? 0) + 1;
      perCompany.set(key, n);
      if (key && n > MAX_PER_COMPANY) hidden++;
      return !key || n <= MAX_PER_COMPANY;
    });
  }
  if (c.demo) await sleep(500);
  emit({
    type: "step",
    step: "matching",
    status: "done",
    message: `${ranked.length} listings ranked${hidden ? ` · ${hidden} repeat posts from the same company hidden` : ""}`,
  });

  // 4. DRAFT
  emit({ type: "step", step: "drafting", status: "running", message: "Preparing applications…" });
  emit({ type: "step", step: "drafting", status: "done", message: "Drafts coming in step 5" });

  const result: SearchResult = {
    mode: req.mode,
    place: stage.label,
    center: stage.center,
    countryCode: stage.countryCode,
    radiusKm: req.radiusKm,
    listings: ranked,
    sources: stage.sources,
    stats: {
      collected: stage.collected,
      withinRadius: stage.kept.length,
      dropped: stage.collected - stage.kept.length,
      newCount: 0,
    },
    usedDemoData: stage.usedDemoData,
    warnings: c.warnings,
    finishedAt: new Date().toISOString(),
  };
  await Promise.all([writeJson("results.json", result), flushGeocache()]);
  return result;
}
