import sample from "@/data/sample-listings.json";
import { DEMO_CENTER, haversineKm } from "./geo";
import { heuristicScore } from "./heuristic";
import { writeJson } from "./store";
import type { Listing, RankedListing, SearchEvent, SearchRequest, SearchResult } from "./types";

type Emit = (event: SearchEvent) => void;

export const isDemoMode = () => process.env.DEMO_MODE === "true";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function runSearch(req: SearchRequest, emit: Emit): Promise<SearchResult> {
  const warnings: string[] = [];
  const demo = isDemoMode();

  emit({ type: "step", step: "collecting", status: "running", message: "Collecting listings…" });
  const listings = sample as Listing[];
  if (demo) await sleep(600);
  emit({ type: "step", step: "collecting", status: "done", message: `${listings.length} listings collected` });

  emit({ type: "step", step: "filtering", status: "running", message: `Filtering within ${req.radiusKm} km…` });
  const center = DEMO_CENTER;
  const nearby = listings
    .map((l) => ({
      listing: l,
      distanceKm: l.lat != null && l.lng != null ? haversineKm(center, { lat: l.lat, lng: l.lng }) : null,
    }))
    .filter((x) => x.distanceKm != null && x.distanceKm <= req.radiusKm);
  if (demo) await sleep(500);
  emit({ type: "step", step: "filtering", status: "done", message: `${nearby.length} within ${req.radiusKm} km` });

  emit({ type: "step", step: "matching", status: "running", message: "Scoring against your profile…" });
  const ranked: RankedListing[] = nearby
    .map(({ listing, distanceKm }) => ({
      ...listing,
      distanceKm,
      ...heuristicScore(listing, req.profile),
      isNew: false,
    }))
    .sort((a, b) => b.score - a.score);
  if (demo) await sleep(600);
  emit({ type: "step", step: "matching", status: "done", message: `${ranked.length} listings ranked` });

  emit({ type: "step", step: "drafting", status: "running", message: "Preparing applications…" });
  if (demo) await sleep(400);
  emit({ type: "step", step: "drafting", status: "done", message: "Drafts coming in step 5" });

  const result: SearchResult = {
    place: req.place,
    center,
    radiusKm: req.radiusKm,
    listings: ranked,
    stats: {
      collected: listings.length,
      withinRadius: nearby.length,
      dropped: listings.length - nearby.length,
      newCount: 0,
    },
    usedDemoData: true,
    warnings,
    finishedAt: new Date().toISOString(),
  };
  await writeJson("results.json", result);
  return result;
}
