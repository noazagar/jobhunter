import { ApifyClient } from "apify-client";
import {
  actorsForCountry,
  MAX_CHARGE_USD_PER_RUN,
  RUN_MEMORY_MB,
  RUN_TIMEOUT_SECS,
  ITEMS_PER_ACTOR,
  type SearchContext,
} from "@/config/actors";
import { normalize } from "./normalize";
import type { Listing, SourceStat } from "./types";

let client: ApifyClient | null = null;

export function getApify(): ApifyClient | null {
  if (!process.env.APIFY_TOKEN) return null;
  client ??= new ApifyClient({ token: process.env.APIFY_TOKEN });
  return client;
}

export async function runActor(
  id: string,
  input: Record<string, unknown>,
  limit = ITEMS_PER_ACTOR,
  maxChargeUsd = MAX_CHARGE_USD_PER_RUN,
): Promise<Record<string, unknown>[]> {
  const apify = getApify();
  if (!apify) throw new Error("APIFY_TOKEN is not set");
  const run = await apify.actor(id).call(input, {
    runTimeoutSecs: RUN_TIMEOUT_SECS,
    memory: RUN_MEMORY_MB,
    maxTotalChargeUsd: maxChargeUsd,
    waitSecs: RUN_TIMEOUT_SECS + 30,
    log: null,
  });
  // Even a timed-out or aborted run may have pushed usable items, so read the dataset regardless.
  const { items } = await apify.dataset(run.defaultDatasetId).listItems({ limit });
  if (!items.length && run.status !== "SUCCEEDED") throw new Error(`run ${run.status.toLowerCase()}`);
  return items as Record<string, unknown>[];
}

/** Runs all job Actors for the country in parallel; one failing source never fails the whole search. */
export async function collectListings(
  ctx: SearchContext,
  onProgress: (stats: SourceStat[]) => void,
): Promise<{ listings: Listing[]; sources: SourceStat[] }> {
  const actors = actorsForCountry(ctx.countryCode);
  const stats: SourceStat[] = actors.map((a) => ({ key: a.key, label: a.label, count: -1 }));
  const listings: Listing[] = [];

  await Promise.all(
    actors.map(async (actor, i) => {
      try {
        const items = await runActor(actor.id, actor.input(ctx));
        const mapped = normalize(actor.key, items);
        listings.push(...mapped);
        stats[i] = { ...stats[i], count: mapped.length };
      } catch (err) {
        console.warn(`[apify] ${actor.id} failed:`, (err as Error).message);
        stats[i] = { ...stats[i], count: 0, error: "unavailable" };
      }
      onProgress([...stats]);
    }),
  );

  return { listings, sources: stats };
}
