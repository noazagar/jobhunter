import type { Source } from "@/lib/types";

/** Max listings requested from each Actor per run. A broad search asks for more. */
export const ITEMS_PER_ACTOR = 20;
export const BROAD_ITEMS_PER_ACTOR = 40;
/** Hard spending cap per Actor run (pay-per-event Actors stop when they hit it). */
export const MAX_CHARGE_USD_PER_RUN = 0.1;
export const RUN_TIMEOUT_SECS = 150;
export const RUN_MEMORY_MB = 1024;

export interface SearchContext {
  /** Boolean query for LinkedIn and Indeed. Empty means a broad location search. */
  keywords: string;
  /** Same terms without OR/AND, for boards that take a plain query. */
  plainKeywords: string;
  /** True when the user did not add search terms, so more listings are requested. */
  broad: boolean;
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
      ...(ctx.keywords ? { position: ctx.keywords } : {}),
      location: ctx.city,
      country: ctx.countryCode.toUpperCase(),
      maxItemsPerSearch: ctx.broad ? BROAD_ITEMS_PER_ACTOR : ITEMS_PER_ACTOR,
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
      ...(ctx.keywords ? { keywords: ctx.keywords } : {}),
      location: `${ctx.cityEn}, ${ctx.countryEn}`,
      distance: Math.max(5, Math.round(ctx.radiusKm * 0.621)),
      limitPerSource: ctx.broad ? BROAD_ITEMS_PER_ACTOR : ITEMS_PER_ACTOR,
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
      ...(ctx.plainKeywords ? { query: ctx.plainKeywords } : {}),
      location: ctx.city.toLowerCase(),
      radius: String(Math.min(100, Math.max(5, Math.round(ctx.radiusKm)))),
      maxResults: ctx.broad ? BROAD_ITEMS_PER_ACTOR : ITEMS_PER_ACTOR,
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
      ...(ctx.plainKeywords ? { query: ctx.plainKeywords } : {}),
      ...(ctx.state && ctx.state === ctx.city ? { region: ctx.state } : { location: ctx.city }),
      maxResults: ctx.broad ? BROAD_ITEMS_PER_ACTOR : ITEMS_PER_ACTOR,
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
      ...(ctx.plainKeywords ? { query: ctx.plainKeywords } : {}),
      location: ctx.city,
      radiusKm: AMS_RADIUS_PRESETS.find((r) => r >= ctx.radiusKm) ?? 100,
      maxResults: ctx.broad ? BROAD_ITEMS_PER_ACTOR : ITEMS_PER_ACTOR,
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

/** Countries the Indeed actor accepts. Croatia and several neighbours are not in this list. */
export const INDEED_COUNTRIES = new Set([
  "aq", "ar", "au", "at", "bh", "be", "br", "ca", "cl", "cn", "co", "cr", "cz", "dk", "ec", "eg", "fi", "fr", "de",
  "gr", "hk", "hu", "in", "id", "ie", "il", "it", "jp", "kw", "lu", "mx", "ma", "nl", "nz", "ng", "no", "om", "pk",
  "pa", "pe", "ph", "pl", "pt", "qa", "ro", "sa", "sg", "za", "kr", "es", "se", "ch", "tw", "th", "tr", "ua", "ae",
  "gb", "us", "uy", "ve", "vn",
]);

export const actorsForCountry = (countryCode: string) =>
  JOB_ACTORS.filter(
    (a) => a.enabled && (a.countries === "all" || a.countries.includes(countryCode)) && (a.key !== "indeed" || INDEED_COUNTRIES.has(countryCode)),
  );

// ---------------------------------------------------------------------------------------------
// Remote mode
// ---------------------------------------------------------------------------------------------

export interface RemoteContext {
  keywords: string;
  plainKeywords: string;
  broad: boolean;
  /** English skill/role words for the remote boards, which are mostly English-language. */
  skillKeywords: string[];
  /** Countries the user picked (home first); with `anywhere` they only steer the local boards. */
  countries: { code: string; name: string }[];
  anywhere: boolean;
}

export interface ActorRun {
  key: Exclude<Source, "demo">;
  label: string;
  id: string;
  input: Record<string, unknown>;
}

export const REMOTE_AGGREGATOR_ACTOR = "memo23/remote-jobs-aggregator";
/** LinkedIn runs once per country, so cap how many countries get their own run. */
const MAX_LINKEDIN_REMOTE_RUNS = 3;

export function remoteRuns(ctx: RemoteContext): ActorRun[] {
  const linkedin = JOB_ACTORS.find((a) => a.key === "linkedin")!;
  const karriere = JOB_ACTORS.find((a) => a.key === "karriere")!;
  const runs: ActorRun[] = [
    {
      key: "remote",
      label: "Remote boards",
      id: REMOTE_AGGREGATOR_ACTOR,
      input: {
        // Jobs open to "Anywhere" always pass the countries filter.
        countries: ctx.anywhere ? [] : ctx.countries.map((c) => c.code.toUpperCase()),
        includeKeywords: ctx.broad ? [] : ctx.skillKeywords,
        timeFilter: "30d",
        maxItems: ctx.broad ? BROAD_ITEMS_PER_ACTOR : ITEMS_PER_ACTOR,
        descriptionFormat: "text",
        descriptionMaxLength: 1500,
      },
    },
  ];

  const linkedinLocations = ctx.anywhere ? ["Worldwide"] : ctx.countries.slice(0, MAX_LINKEDIN_REMOTE_RUNS).map((c) => c.name);
  for (const location of linkedinLocations) {
    runs.push({
      key: "linkedin",
      label: linkedinLocations.length > 1 ? `LinkedIn ${location}` : "LinkedIn",
      id: linkedin.id,
      input: {
        keywords: ctx.broad ? "remote" : `${ctx.plainKeywords} remote`,
        location,
        limitPerSource: ctx.broad ? BROAD_ITEMS_PER_ACTOR : ITEMS_PER_ACTOR,
        scrapeCompany: false,
      },
    });
  }

  if (karriere.enabled && ctx.countries.some((c) => c.code === "at")) {
    runs.push({
      key: "karriere",
      label: "karriere.at",
      id: karriere.id,
      input: {
        ...(ctx.plainKeywords ? { query: ctx.plainKeywords } : {}),
        remoteOnly: true,
        maxResults: ctx.broad ? BROAD_ITEMS_PER_ACTOR : ITEMS_PER_ACTOR,
        includeDetails: true,
        descriptionFormat: "text",
        descriptionMaxLength: 1500,
      },
    });
  }
  return runs;
}

export const nearbyRuns = (ctx: SearchContext): ActorRun[] =>
  actorsForCountry(ctx.countryCode).map((a) => ({ key: a.key, label: a.label, id: a.id, input: a.input(ctx) }));
