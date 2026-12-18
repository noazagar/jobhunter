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

`source` is one of `indeed | linkedin | karriere | willhaben | ams | demo`.

## Pipeline (`src/lib/pipeline.ts`)

`POST /api/search` streams NDJSON events (`{type:"step", step, status}` ... `{type:"result", data}`). The UI uses these events to show live per-step progress.

1. **Collect** (`src/lib/apify.ts`, Actor IDs and inputs in `src/config/actors.ts`). The user's place is geocoded first to get its country and local city name ("Wien"). The Actors for that country then run in parallel, and one failing source never fails the run.
   - Everywhere: `misceres/indeed-scraper` (`country` = ISO code) and `curious_coder/linkedin-jobs-scraper`.
   - Austria (the Vienna focus): `blackfalcondata/karriere-at-scraper`, `blackfalcondata/willhaben-scraper` and `blackfalcondata/ams-austria-job-scraper`. AMS returns exact lat/lng.
   - ~~Google Jobs~~ is dropped: about $70 per 1,000 results is too expensive.
   - `compass/crawler-google-places`: in the radius step, one batched Maps run looks up company addresses for listings whose location is only "Vienna".
   - Each run requests 20 items and has a `maxTotalChargeUsd: 0.10` cap, a timeout and a memory limit.
   - **Vienna specifics:** an offline district resolver (`src/lib/vienna.ts`) maps "1070", "7. Bezirk", "Wien, Neubau" or a branch named in the title to the district's centre, with no network call. Cards show the district. The search-term chips use Austrian terms (Teilzeit, geringfügig, Werkstudent, Praktikum), and keyword scoring knows the German synonyms.
2. **Normalize** (`src/lib/normalize.ts`). One mapper per Actor turns its results into a `Listing`. Listings are deduped by canonical URL (query string removed for LinkedIn/Indeed), with a title+company fallback key.
3. **Radius** (`src/lib/geo.ts`). The user's place and each listing location are geocoded with Nominatim. Calls are limited to 1 request/sec with a proper User-Agent, and results are cached in `geocache.json`. Coordinates from Maps are used when present. The haversine formula filters listings to the radius, and distance is shown on each card. Listings that can't be geocoded are dropped, and the run reports how many.
4. **Match** (`src/lib/grok.ts`). One batched Grok call scores up to about 40 listings, with descriptions truncated to about 600 characters. It must return JSON `[{id, score, reason}]`, which is validated with `zod`. Results are clamped to 0-100 and sorted. If Grok fails, a keyword-overlap heuristic takes over so the demo never breaks.
5. **Prepare**. For the top 5 matches, parallel Grok calls return `{coverLetter, emailSubject, emailBody}` (validated). If Grok fails, template drafts are used instead.
6. **Approve** (client side). Each card has an editable draft. **Approve** unlocks:
   - a `mailto:` link plus "Copy email" and "Copy cover letter" buttons
   - a downloadable `.ics` file with an interview slot proposed for the next weekday at 10:00, 45 minutes long, generated in `src/lib/ics.ts`.
   Nothing is ever sent automatically.
7. **Watch**. A toggle re-runs the same search every N minutes (default 5) with `watch: true`. The server compares results against `seen.json`, and new listings get `isNew` and a "NEW" badge. A toast shows "3 new jobs near Amsterdam".

### Remote mode

A Nearby / Remote toggle sits at the top of the form. Remote mode has no place or radius. Instead:

- **Your country** (where you live, default Austria), **Also open to** (up to 4 extra countries), and an **Anywhere in the world** switch that removes the country restriction.
- **Collect** (`remoteRuns` in `src/config/actors.ts`): the `memo23/remote-jobs-aggregator` Actor (RemoteOK, We Work Remotely, Remotive, Himalayas, Jobicy, Arbeitnow, filtered by country and skills), LinkedIn "<terms> remote" once per country (max 3, or "Worldwide"), and karriere.at `remoteOnly` when Austria is selected.
- **Filter** replaces the radius step. It drops listings that aren't remote or hybrid, listings whose eligible regions exclude your countries ("Europe", "EMEA", "DACH" and "Anywhere" count as open), and titles that restrict the region, such as "(US-REMOTE)".
- **Match**: hybrid jobs rank 10 points below fully remote ones, and at most 3 posts per company are kept, because staffing agencies flood LinkedIn with near-identical remote ads.
- Cards show a Remote/Hybrid badge and "Open to: …" (or "Office: …" for hybrid jobs) instead of a distance.

## Reliability

- `DEMO_MODE=true` skips collection and loads `src/data/sample-listings.json`: 16 realistic Vienna listings with coordinates, a few of them outside the default radius. It still runs radius, matching and drafts, and those steps fall back offline as well.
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

- About 20 items per Actor per run. A Vienna search (5 job Actors, about 100 results) costs roughly $0.10-0.15. Outside Austria only 2 Actors run.
- Watch mode defaults to 5 minutes, with a 2-minute minimum, and stops when the tab is closed.
