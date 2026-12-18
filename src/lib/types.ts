export type Source = "indeed" | "linkedin" | "karriere" | "willhaben" | "ams" | "remote" | "demo";

export type SearchMode = "nearby" | "remote";

export interface RemoteOptions {
  /** Lowercase ISO country code of where the user lives. */
  homeCountry: string;
  extraCountries: string[];
  /** No location restriction at all. */
  anywhere: boolean;
  /** How many of the best remote matches to keep. */
  maxJobs: 10 | 25 | 50;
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
  /** Real experience, in the user's own words. Drafts may only repeat this. */
  background: string;
}

export interface Origin {
  lat: number;
  lng: number;
}

export interface SearchRequest {
  mode: SearchMode;
  place: string;
  radiusKm: number;
  remote: RemoteOptions;
  /** Short search terms sent to the job boards; derived from `profile.desiredJob` when empty. */
  keywords: string;
  profile: Profile;
  /** Exact point the radius is measured from. Falls back to the geocoded place. */
  origin?: Origin | null;
  watch?: boolean;
  /** Employers with no posted listing. Demo data only; no live maps lookup. */
  hidden?: { enabled: boolean; categories: string[] };
}

export interface CvDraft {
  summary: string;
  highlights: string[];
  also: string[];
  /** Requirements from the job that are not in the profile, so they were left off. */
  leftOff: string[];
  letter: string;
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
  /** Sample employers with no posting, inside the search radius. */
  businesses?: HiddenBusiness[];
}

export interface HiddenBusiness {
  id: string;
  name: string;
  categoryId: string;
  category: string;
  address: string;
  lat: number;
  lng: number;
  distanceKm: number;
  website: string | null;
  phone: string | null;
  hiringSignal: "explicit" | "likely" | "none";
  confidence: number;
  evidence: string;
  roleFit: string;
  contactEmail: string | null;
  contactUrl: string | null;
  language: string;
}

export type SearchEvent =
  | { type: "step"; step: StepId; status: StepStatus; message?: string }
  | { type: "result"; data: SearchResult }
  | { type: "error"; message: string };
