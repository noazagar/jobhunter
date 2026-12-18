import { readJson, writeJson } from "./store";
import type { RankedListing } from "./types";

const CACHE = "translate-cache.json";
const MAX_CHARS = 420;

const OTHER_LANGUAGE =
  /[äöüßÄÖÜ]|:in\b|\b(und|der|die|das|wir|suchen|für|mit|eine|oder|kenntnisse|teilzeit|vollzeit|werkstudent|aushilfe|geringfügig|hledáme|práce|nabízíme|tražimo|posao|nous|recherchons|buscamos|cerchiamo)\b/i;

function needsEnglish(text: string): boolean {
  return OTHER_LANGUAGE.test(text.slice(0, 600));
}

const CALL_BUDGET = 24;

async function translateOne(text: string, cache: Record<string, string>, budget: { left: number }): Promise<string | null> {
  const q = text.replace(/\s+/g, " ").trim().slice(0, MAX_CHARS);
  if (!q || !needsEnglish(q)) return q;
  if (cache[q]) return cache[q];
  if (budget.left <= 0) return null;
  budget.left -= 1;
  const pair = /[äöüßÄÖÜ]|:in\b|\b(und|der|die|für|werkstudent|aushilfe)\b/i.test(q)
    ? "de|en"
    : /[čďěňřšťůž]|\b(práce|hledáme|nabízíme)\b/i.test(q)
      ? "cs|en"
      : /[ćđšž]|\b(tražimo|posao)\b/i.test(q)
        ? "hr|en"
        : "autodetect|en";
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(q)}&langpair=${pair}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    quotaFinished?: boolean;
    responseData?: { translatedText?: string };
  };
  if (data.quotaFinished) return null;
  const out = data.responseData?.translatedText?.trim();
  if (!out || /MYMEMORY WARNING|PLEASE SELECT|INVALID LANGUAGE|QUERY LENGTH/i.test(out)) return null;
  cache[q] = out;
  return out;
}

/** Rewrites non-English titles and the start of each description. Originals stay if translation is unavailable. */
export async function translateListings(listings: RankedListing[]): Promise<{ listings: RankedListing[]; incomplete: boolean }> {
  const cache = await readJson<Record<string, string>>(CACHE, {});
  const budget = { left: CALL_BUDGET };
  let incomplete = false;
  const next: RankedListing[] = [];

  for (const listing of listings) {
    const title = needsEnglish(listing.title) ? await translateOne(listing.title, cache, budget) : listing.title;
    const description = needsEnglish(listing.description) ? await translateOne(listing.description, cache, budget) : listing.description;
    const employmentType =
      listing.employmentType && needsEnglish(listing.employmentType)
        ? await translateOne(listing.employmentType, cache, budget)
        : listing.employmentType;
    if (title == null || description == null) incomplete = true;
    const translatedDescription = description ?? listing.description;
    const rest = listing.description.length > MAX_CHARS ? listing.description.slice(MAX_CHARS) : "";
    next.push({
      ...listing,
      title: title || listing.title,
      employmentType: employmentType || listing.employmentType,
      description: rest && translatedDescription !== listing.description ? `${translatedDescription}${rest}` : translatedDescription,
    });
  }

  await writeJson(CACHE, cache);
  return { listings: next, incomplete };
}
