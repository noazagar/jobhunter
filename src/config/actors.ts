import type { Source } from "@/lib/types";

/** Max listings requested from each Actor per run. Keep low: every result costs credits. */
export const ITEMS_PER_ACTOR = 20;
/** Hard spending cap per Actor run (pay-per-event Actors stop when they hit it). */
export const MAX_CHARGE_USD_PER_RUN = 0.1;
export const RUN_TIMEOUT_SECS = 150;
export const RUN_MEMORY_MB = 1024;

export interface SearchContext {
  keywords: string;
  /** City name in the local language, e.g. "Wien". */
  city: string;
  /** City name in English, e.g. "Vienna". */
  cityEn: string;
  countryCode: string; // ISO 3166-1 alpha-2, lowercase
  countryEn: string;
  state: string | null;
  radiusKm: number;
}

export interface ActorConfig {
  key: Exclude<Source, "demo">;
  label: string;
  id: string;
  /** Lowercase ISO country codes this source covers, or "all". */
  countries: string[] | "all";
  enabled: boolean;
  input: (ctx: SearchContext) => Record<string, unknown>;
}

const AMS_RADIUS_PRESETS = [5, 10, 20, 50, 75, 100];

export const JOB_ACTORS: ActorConfig[] = [
  {
    key: "indeed",
    label: "Indeed",
    id: "misceres/indeed-scraper",
    countries: "all",
    enabled: true,
    input: (ctx) => ({
      position: ctx.keywords,
      location: ctx.city,
      country: ctx.countryCode.toUpperCase(),
      maxItemsPerSearch: ITEMS_PER_ACTOR,
      saveOnlyUniqueItems: true,
    }),
  },
  {
    key: "linkedin",
    label: "LinkedIn",
    id: "curious_coder/linkedin-jobs-scraper",
    countries: "all",
    enabled: true,
    input: (ctx) => ({
      keywords: ctx.keywords,
      location: `${ctx.cityEn}, ${ctx.countryEn}`,
      distance: Math.max(5, Math.round(ctx.radiusKm * 0.621)),
      limitPerSource: ITEMS_PER_ACTOR,
      scrapeCompany: false,
    }),
  },
  {
    key: "karriere",
    label: "karriere.at",
    id: "blackfalcondata/karriere-at-scraper",
    countries: ["at"],
    enabled: true,
    input: (ctx) => ({
      query: ctx.keywords,
      location: ctx.city.toLowerCase(),
      radius: String(Math.min(100, Math.max(5, Math.round(ctx.radiusKm)))),
      maxResults: ITEMS_PER_ACTOR,
      includeDetails: true,
      descriptionFormat: "text",
      descriptionMaxLength: 1500,
    }),
  },
  {
    key: "willhaben",
    label: "willhaben",
    id: "blackfalcondata/willhaben-scraper",
    countries: ["at"],
    enabled: true,
    input: (ctx) => ({
      query: ctx.keywords,
      ...(ctx.state && ctx.state === ctx.city ? { region: ctx.state } : { location: ctx.city }),
      maxResults: ITEMS_PER_ACTOR,
      descriptionFormat: "text",
      descriptionMaxLength: 1500,
    }),
  },
  {
    key: "ams",
    label: "AMS",
    id: "blackfalcondata/ams-austria-job-scraper",
    countries: ["at"],
    enabled: true,
    input: (ctx) => ({
      query: ctx.keywords,
      location: ctx.city,
      radiusKm: AMS_RADIUS_PRESETS.find((r) => r >= ctx.radiusKm) ?? 100,
      maxResults: ITEMS_PER_ACTOR,
      descriptionFormat: "text",
      descriptionMaxLength: 1500,
    }),
  },
];

/** Used in the radius step to look up precise company addresses (lat/lng) for vague listing locations. */
export const GOOGLE_MAPS_ACTOR = {
  id: "compass/crawler-google-places",
  maxCompanies: 10,
  // The Actor refuses runs capped below $0.50; 10 one-place lookups actually cost about $0.02.
  maxChargeUsd: 0.5,
};

export const actorsForCountry = (countryCode: string) =>
  JOB_ACTORS.filter((a) => a.enabled && (a.countries === "all" || a.countries.includes(countryCode)));
