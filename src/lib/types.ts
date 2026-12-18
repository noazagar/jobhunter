export type Source = "indeed" | "linkedin" | "karriere" | "willhaben" | "ams" | "demo";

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
}

export interface Profile {
  skills: string;
  availability: string;
  languages: string;
  desiredJob: string;
}

export interface SearchRequest {
  place: string;
  radiusKm: number;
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
