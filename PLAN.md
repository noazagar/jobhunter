# JobHunter: Build Plan

The goal is a thin version that works end to end first, then more features. Every step must leave the app demo-able.

## Stack

- Next.js 16 (App Router, TypeScript), Tailwind v4, one page (`src/app/page.tsx`).
- Server work runs in Route Handlers under `src/app/api/*`.
- No database. JSON files live in `/data` (gitignored): `results.json` (last run), `seen.json` (URLs already shown, for Watch), `geocache.json` (Nominatim cache).
- Secrets come only from `.env.local`. `.env*` is gitignored and `.env.example` is committed.

| Env var | Purpose |
| --- | --- |
| `APIFY_TOKEN` | Runs Apify Actors |
| `XAI_API_KEY` | Grok scoring and drafts (`https://api.x.ai/v1`, model `grok-4.7`) |
| `DEMO_MODE` | `true` returns saved sample listings and skips scraping |

## Data model (`src/lib/types.ts`)

```ts
Listing        { id, title, company, location, url, description, source, postedAt, lat?, lng? }
Profile        { skills, availability, languages, desiredJob }
SearchRequest  { place, radiusKm, profile }
RankedListing  Listing & { distanceKm, score, reason, isNew, drafts?: { coverLetter, emailSubject, emailBody } }
```

`source` is one of `indeed | linkedin | google-jobs | demo`.

## Pipeline (`src/lib/pipeline.ts`)

`POST /api/search` streams NDJSON events (`{type:"step", step, status}` ... `{type:"result", data}`). The UI uses these events to show live per-step progress.

1. **Collect** (`src/lib/apify.ts`, Actor IDs and inputs in `src/config/actors.ts`). Job Actors run in parallel with `Promise.allSettled`, so one failing source doesn't kill the run.
   - `misceres/indeed-scraper`: `{ position, location, country, maxItemsPerSearch: 20 }`. `country` is the ISO code from geocoding the user's place.
   - `curious_coder/linkedin-jobs-scraper`: `{ keywords, location, limitPerSource: 20, scrapeCompany: false }`.
   - `orgupdate/google-jobs-scraper`: `{ includeKeyword, locationName, countryName, pagesToFetch: 1 }`. **Off by default** because it costs about $70 per 1,000 jobs. Enable it in config.
   - `compass/crawler-google-places`: after the job runs, one batched Maps run looks up the company addresses (`searchStringsArray` = up to 10 company names, `locationQuery` = city, `maxCrawledPlacesPerSearch: 1`). The returned lat/lng gives a precise distance.
   - Every run uses `maxItems`/limit around 20, plus `timeout` and `memory` caps on `.call()`.
2. **Normalize** (`src/lib/normalize.ts`). One mapper per Actor turns its results into a `Listing`. Listings are deduped by canonical URL (query string removed for LinkedIn/Indeed), with a title+company fallback key.
3. **Radius** (`src/lib/geo.ts`). The user's place and each listing location are geocoded with Nominatim. Calls are limited to 1 request/sec with a proper User-Agent, and results are cached in `geocache.json`. Coordinates from Maps are used when present. The haversine formula filters listings to the radius, and distance is shown on each card. Listings that can't be geocoded are dropped, and the run reports how many.
4. **Match** (`src/lib/grok.ts`). One batched Grok call scores up to about 40 listings, with descriptions truncated to about 600 characters. It must return JSON `[{id, score, reason}]`, which is validated with `zod`. Results are clamped to 0-100 and sorted. If Grok fails, a keyword-overlap heuristic takes over so the demo never breaks.
5. **Prepare**. For the top 5 matches, parallel Grok calls return `{coverLetter, emailSubject, emailBody}` (validated). If Grok fails, template drafts are used instead.
6. **Approve** (client side). Each card has an editable draft. **Approve** unlocks:
   - a `mailto:` link plus "Copy email" and "Copy cover letter" buttons
   - a downloadable `.ics` file with an interview slot proposed for the next weekday at 10:00, 45 minutes long, generated in `src/lib/ics.ts`.
   Nothing is ever sent automatically.
7. **Watch**. A toggle re-runs the same search every N minutes (default 5) with `watch: true`. The server compares results against `seen.json`, and new listings get `isNew` and a "NEW" badge. A toast shows "3 new jobs near Amsterdam".

## Reliability

- `DEMO_MODE=true` skips collection and loads `src/data/sample-listings.json`: about 15 realistic listings with coordinates. It still runs radius, matching and drafts, and those steps fall back offline as well.
- If live collection returns 0 listings or throws, the run automatically falls back to sample data and shows a visible "showing demo data" banner.
- Each step has a status (pending, running, done, error) and a friendly message. Errors are shown in the UI and never as raw stack traces.

## UI

A single page. The left column holds the search form: place, radius slider, skills, availability, languages, desired job, and a Watch toggle. The right column shows a step progress bar (Collecting, Filtering, Matching, Drafting), then a summary line and a grid of result cards.

Each card shows the score ring, title, company, source badge, distance, posted date, Grok reason, a "NEW" badge, expandable drafts, and Approve. The palette is neutral slate with one accent color. It's responsive and uses no UI library, just Tailwind.

## Build order (each step is reported when done)

1. **Scaffold + UI with demo data**: types, sample listings, streaming `/api/search` that returns demo data, full page UI with progress and cards.
2. **Apify collection for one city**: `apify-client`, actor config, Indeed and LinkedIn mappers, dedupe, fallback to demo.
3. **Radius filter**: Nominatim with cache and rate limit, haversine, Maps company lookup, distance on cards.
4. **Grok scoring**: `openai` SDK pointed at xAI, zod validation, heuristic fallback, sorting.
5. **Drafts + Approve + .ics**: Grok drafts for the top 5, approve flow, mailto, copy, `.ics` download.
6. **Live Watch mode**: interval re-run, `seen.json` diff, NEW badges, toasts.

Then: README (setup, keys, how it works, credits to Apify and Grok Build).

## Cost guardrails

- About 20 items per Actor per run. Two job Actors plus one small Maps run come to roughly $0.10 or less per search.
- Watch mode defaults to 5 minutes, with a 2-minute minimum, and stops when the tab is closed.
