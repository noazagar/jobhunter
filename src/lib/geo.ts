import { readJson, writeJson } from "./store";

export interface LatLng {
  lat: number;
  lng: number;
}

export interface GeocodeHit extends LatLng {
  countryCode: string | null;
  city: string | null;
  state: string | null;
  type: string | null;
}

export function haversineKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

// Nominatim usage policy: max 1 request/second, identifying User-Agent, cache results.
const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
const USER_AGENT = "JobHunter/0.1 (hackathon demo; https://github.com/)";
const CACHE_FILE = "geocache.json";

let cache: Record<string, GeocodeHit | null> | null = null;
let queue: Promise<unknown> = Promise.resolve();
let lastCall = 0;
let dirty = false;

async function loadCache() {
  if (!cache) cache = await readJson<Record<string, GeocodeHit | null>>(CACHE_FILE, {});
  return cache;
}

export async function flushGeocache() {
  if (cache && dirty) {
    dirty = false;
    await writeJson(CACHE_FILE, cache);
  }
}

function rateLimited<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const wait = lastCall + 1100 - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastCall = Date.now();
    return fn();
  });
  queue = run.catch(() => undefined);
  return run;
}

export async function geocode(query: string, countryCode?: string | null): Promise<GeocodeHit | null> {
  const q = query.trim().replace(/\s+/g, " ");
  if (!q) return null;
  const key = `${countryCode ?? "*"}|${q.toLowerCase()}`;
  const c = await loadCache();
  if (key in c) return c[key];

  try {
    const hit = await rateLimited(async () => {
      const params = new URLSearchParams({ q, format: "jsonv2", limit: "1", addressdetails: "1" });
      if (countryCode) params.set("countrycodes", countryCode);
      const res = await fetch(`${NOMINATIM_URL}?${params}`, {
        // No Accept-Language: Nominatim then returns local names ("Wien"), which local job boards expect.
        headers: { "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw new Error(`Nominatim ${res.status}`);
      const [r] = (await res.json()) as Array<{
        lat: string;
        lon: string;
        addresstype?: string;
        address?: Record<string, string>;
      }>;
      if (!r) return null;
      const a = r.address ?? {};
      return {
        lat: Number(r.lat),
        lng: Number(r.lon),
        countryCode: a.country_code ?? null,
        city: a.city ?? a.town ?? a.village ?? a.municipality ?? null,
        state: a.state ?? null,
        type: r.addresstype ?? null,
      } satisfies GeocodeHit;
    });
    c[key] = hit;
    dirty = true;
    return hit;
  } catch (err) {
    console.warn("[geocode] failed", q, (err as Error).message);
    return null;
  }
}
