export type Source = "indeed" | "linkedin" | "karriere" | "willhaben" | "ams" | "remote" | "demo";

export type SearchMode = "nearby" | "remote";

export interface RemoteOptions {
  /** Lowercase ISO country code of where the user lives. */
  homeCountry: string;
  extraCountries: string[];
  /** No location restriction at all. */
  anywhere: boolean;
}

export interface Listing {
  id: string;
  title: string;
  company: string;
  location: string;
  url: string;
  description: string;
  source: Source;
  postedAt: string | null;
  lat?: number;
  lng?: number;
  /** Address of the employer, when the source provides one (better geocoding than `location`). */
  address?: string;
  salary?: string;
  employmentType?: string;
  contactEmail?: string;
  workArrangement?: "remote" | "hybrid";
  /** Where remote applicants may live, e.g. "Europe, Austria" or "Anywhere". */
  eligibleRegions?: string;
  /** Original board for aggregated sources, e.g. "RemoteOK". */
  board?: string;
}

export interface Profile {
  skills: string;
  availability: string;
  languages: string;
  desiredJob: string;
}

export interface SearchRequest {
  mode: SearchMode;
  place: string;
  radiusKm: number;
  remote: RemoteOptions;
  /** Short search terms sent to the job boards; derived from `profile.desiredJob` when empty. */
  keywords: string;
  profile: Profile;
  watch?: boolean;
}

export interface Drafts {
  coverLetter: string;
  emailSubject: string;
  emailBody: string;
}

export type GeoPrecision = "exact" | "address" | "district" | "city";

export interface RankedListing extends Listing {
  distanceKm: number | null;
  geoPrecision: GeoPrecision | null;
  district?: string;
  score: number;
  reason: string;
  isNew: boolean;
  drafts?: Drafts;
}

export type StepId = "collecting" | "filtering" | "matching" | "drafting";
export type StepStatus = "pending" | "running" | "done" | "error";

export interface SourceStat {
  key: Source;
  label: string;
  count: number;
  error?: string;
}

export interface SearchResult {
  mode: SearchMode;
  /** Human label of what was searched: the place, or e.g. "Remote · Austria, Germany". */
  place: string;
  center: { lat: number; lng: number } | null;
  countryCode: string | null;
  radiusKm: number;
  listings: RankedListing[];
  sources: SourceStat[];
  stats: { collected: number; withinRadius: number; dropped: number; newCount: number };
  usedDemoData: boolean;
  warnings: string[];
  finishedAt: string;
}

export type SearchEvent =
  | { type: "step"; step: StepId; status: StepStatus; message?: string }
  | { type: "result"; data: SearchResult }
  | { type: "error"; message: string };
