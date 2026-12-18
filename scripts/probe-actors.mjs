// Dev helper: runs each Actor with a tiny limit and prints the first item's fields.
// Usage: node --env-file=.env.local scripts/probe-actors.mjs [actorKey...]
import { ApifyClient } from "apify-client";
import { writeFileSync, mkdirSync } from "fs";

const client = new ApifyClient({ token: process.env.APIFY_TOKEN });
const N = 3;

const probes = {
  indeed: ["misceres/indeed-scraper", { position: "Teilzeit", location: "Wien", country: "AT", maxItemsPerSearch: N }],
  linkedin: ["curious_coder/linkedin-jobs-scraper", { keywords: "student", location: "Vienna, Austria", limitPerSource: N, scrapeCompany: false }],
  karriere: ["blackfalcondata/karriere-at-scraper", { query: "Teilzeit", location: "wien", maxResults: N, includeDetails: true, descriptionFormat: "text", descriptionMaxLength: 400 }],
  willhaben: ["blackfalcondata/willhaben-scraper", { query: "Teilzeit", region: "Wien", maxResults: N, descriptionFormat: "text", descriptionMaxLength: 400 }],
  ams: ["blackfalcondata/ams-austria-job-scraper", { query: "Teilzeit", location: "Wien", maxResults: N, descriptionFormat: "text", descriptionMaxLength: 400 }],
};

const keys = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(probes);
mkdirSync("data/probe", { recursive: true });

await Promise.all(
  keys.map(async (key) => {
    const [id, input] = probes[key];
    const t = Date.now();
    try {
      const run = await client.actor(id).call(input, { waitSecs: 240, maxTotalChargeUsd: 0.05, log: null });
      const { items } = await client.dataset(run.defaultDatasetId).listItems({ limit: N });
      writeFileSync(`data/probe/${key}.json`, JSON.stringify(items, null, 2));
      console.log(`\n=== ${key} (${run.status}, ${items.length} items, ${((Date.now() - t) / 1000).toFixed(0)}s, $${run.usageTotalUsd?.toFixed(4) ?? "?"})`);
      const first = items[0] ?? {};
      for (const [k, v] of Object.entries(first)) {
        const s = typeof v === "string" ? v : JSON.stringify(v);
        console.log(`  ${k}: ${String(s).slice(0, 110)}`);
      }
    } catch (err) {
      console.log(`\n=== ${key} FAILED: ${err.message}`);
    }
  }),
);
