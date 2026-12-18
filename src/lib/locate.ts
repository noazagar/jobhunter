import { GOOGLE_MAPS_ACTOR, type SearchContext } from "@/config/actors";
import { getApify, runActor } from "./apify";
import { geocode, haversineKm, type LatLng } from "./geo";
import { readJson, writeJson } from "./store";
import type { GeoPrecision, Listing } from "./types";
import { formatDistrict, mentionsVienna, resolveViennaDistrict, DISTRICTS } from "./vienna";

export interface Located {
  listing: Listing;
  point: LatLng | null;
  precision: GeoPrecision | null;
  district?: string;
}

const PLACES_CACHE = "places-cache.json";
/** Max distinct listing locations sent to Nominatim per search (1 req/s, so this bounds latency). */
const MAX_NOMINATIM_LOOKUPS = 12;
/** A Maps hit further than this from the search centre is probably a different branch: ignore it. */
const MAX_MAPS_DISTANCE_KM = 60;

/**
 * The job's own location wins. Title and employer address are only consulted when the location is just
 * "Wien"/"Vienna": the address is often a head office elsewhere, while titles often name the branch
 * ("Verkäufer:in – 1020 Wien, Stadioncenter").
 */
function viennaDistrictFor(l: Listing) {
  const fromLocation = resolveViennaDistrict(l.location);
  if (fromLocation) return fromLocation;
  if (l.location && !mentionsVienna(l.location)) return null;
  return resolveViennaDistrict(l.title) ?? resolveViennaDistrict(l.address);
}

function locateOffline(l: Listing, countryCode: string | null): Located {
  const viennaDistrict = countryCode === "at" ? viennaDistrictFor(l) : null;
  const district = viennaDistrict ? formatDistrict(viennaDistrict) : undefined;
  if (l.lat != null && l.lng != null) return { listing: l, point: { lat: l.lat, lng: l.lng }, precision: "exact", district };
  if (viennaDistrict) return { listing: l, point: viennaDistrict.center, precision: "district", district };
  return { listing: l, point: null, precision: null };
}

const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** True when a location string only names the search city (e.g. "Wien, W", "Vienna, Vienna, Austria"). */
function isCityOnly(location: string, ctx: SearchContext): boolean {
  if (!location.trim()) return true;
  const loc = fold(location);
  return [ctx.city, ctx.cityEn].some((c) => c && loc.includes(fold(c)));
}

const companyKey = (company: string, ctx: SearchContext) => `${ctx.countryCode}|${fold(ctx.city)}|${fold(company)}`;

/** One batched Google Maps run for up to N companies; results are cached so Watch mode re-runs are free. */
async function lookupCompanies(companies: string[], ctx: SearchContext, center: LatLng): Promise<Map<string, LatLng>> {
  const cache = await readJson<Record<string, LatLng | null>>(PLACES_CACHE, {});
  const out = new Map<string, LatLng>();
  const missing: string[] = [];
  for (const c of companies) {
    const k = companyKey(c, ctx);
    if (k in cache) {
      if (cache[k]) out.set(c, cache[k]!);
    } else missing.push(c);
  }
  const batch = missing.slice(0, GOOGLE_MAPS_ACTOR.maxCompanies);
  if (!batch.length || !getApify()) return out;

  try {
    const items = await runActor(
      GOOGLE_MAPS_ACTOR.id,
      {
        searchStringsArray: batch,
        locationQuery: `${ctx.cityEn}, ${ctx.countryEn}`,
        maxCrawledPlacesPerSearch: 1,
        language: "de",
        skipClosedPlaces: true,
        scrapePlaceDetailPage: false,
      },
      batch.length * 2,
      GOOGLE_MAPS_ACTOR.maxChargeUsd,
    );
    for (const it of items) {
      const loc = it.location as { lat?: number; lng?: number } | undefined;
      const search = typeof it.searchString === "string" ? it.searchString : "";
      const company = batch.find((c) => c.toLowerCase() === search.toLowerCase());
      if (!company || loc?.lat == null || loc?.lng == null) continue;
      const point = { lat: loc.lat, lng: loc.lng };
      if (haversineKm(center, point) <= MAX_MAPS_DISTANCE_KM) out.set(company, point);
    }
    for (const c of batch) cache[companyKey(c, ctx)] = out.get(c) ?? null;
    await writeJson(PLACES_CACHE, cache);
  } catch (err) {
    console.warn("[maps] company lookup failed:", (err as Error).message);
  }
  return out;
}

/**
 * Gives every listing a point, cheapest source first:
 * exact coordinates from the board → Vienna district (offline) → Google Maps company lookup for
 * city-only locations → Nominatim for other place names → city centre as an approximate fallback.
 */
export async function locateListings(
  listings: Listing[],
  ctx: SearchContext | null,
  center: LatLng,
  onProgress: (msg: string) => void,
): Promise<Located[]> {
  const located = listings.map((l) => locateOffline(l, ctx?.countryCode ?? null));
  if (!ctx) return located;

  const pending = located.filter((x) => !x.point);
  if (!pending.length) return located;
  const cityOnly = pending.filter((x) => isCityOnly(x.listing.location, ctx));
  const elsewhere = pending.filter((x) => !isCityOnly(x.listing.location, ctx));

  const companies = [...new Set(cityOnly.map((x) => x.listing.company).filter((c) => c && c !== "Unknown company"))];
  const locations = [...new Set(elsewhere.map((x) => x.listing.location.trim()))].slice(0, MAX_NOMINATIM_LOOKUPS);
  onProgress(`Looking up ${Math.min(companies.length, GOOGLE_MAPS_ACTOR.maxCompanies)} companies on Google Maps, geocoding ${locations.length} places…`);

  const [companyPoints, cityHit, ...placeHits] = await Promise.all([
    lookupCompanies(companies, ctx, center),
    geocode(`${ctx.city}, ${ctx.countryEn}`, ctx.countryCode),
    ...locations.map((loc) => geocode(loc, ctx.countryCode)),
  ]);
  const placePoints = new Map(locations.map((loc, i) => [loc, placeHits[i]]));
  const cityCenter: LatLng = cityHit ?? (ctx.countryCode === "at" && fold(ctx.city) === "wien" ? DISTRICTS[0].center : center);

  for (const x of cityOnly) {
    const p = companyPoints.get(x.listing.company);
    if (p) {
      const d = ctx.countryCode === "at" ? resolveViennaDistrict(nearestDistrictPostal(p)) : null;
      Object.assign(x, { point: p, precision: "address", district: d ? formatDistrict(d) : undefined });
    } else {
      Object.assign(x, { point: cityCenter, precision: "city" });
    }
  }
  for (const x of elsewhere) {
    const hit = placePoints.get(x.listing.location.trim());
    if (hit) Object.assign(x, { point: { lat: hit.lat, lng: hit.lng }, precision: "city" });
  }
  return located;
}

/** Nearest Vienna district (by centre) for a point inside the city, as its postal code. */
function nearestDistrictPostal(p: LatLng): string | null {
  let best: { postal: string; d: number } | null = null;
  for (const d of DISTRICTS) {
    const dist = haversineKm(p, d.center);
    if (!best || dist < best.d) best = { postal: d.postalCode, d: dist };
  }
  return best && best.d < 4 ? best.postal : null;
}
