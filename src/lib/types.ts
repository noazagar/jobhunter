export type Source = "indeed" | "linkedin" | "google-jobs" | "demo";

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
  profile: Profile;
  watch?: boolean;
}

export interface Drafts {
  coverLetter: string;
  emailSubject: string;
  emailBody: string;
}

export interface RankedListing extends Listing {
  distanceKm: number | null;
  score: number;
  reason: string;
  isNew: boolean;
  drafts?: Drafts;
}

export type StepId = "collecting" | "filtering" | "matching" | "drafting";
export type StepStatus = "pending" | "running" | "done" | "error";

export interface SearchResult {
  place: string;
  center: { lat: number; lng: number } | null;
  radiusKm: number;
  listings: RankedListing[];
  stats: { collected: number; withinRadius: number; dropped: number; newCount: number };
  usedDemoData: boolean;
  warnings: string[];
  finishedAt: string;
}

export type SearchEvent =
  | { type: "step"; step: StepId; status: StepStatus; message?: string }
  | { type: "result"; data: SearchResult }
  | { type: "error"; message: string };
