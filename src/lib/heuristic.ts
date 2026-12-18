import type { Listing, Profile } from "./types";

const STOPWORDS = new Set([
  "and", "or", "the", "a", "an", "of", "to", "in", "for", "with", "on", "at", "job", "jobs",
  "i", "my", "me", "am", "is", "be", "work", "want", "looking", "some", "any", "per", "week",
]);

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9+#.\u00c0-\u024f-]+/)
    .map((t) => t.replace(/^[.-]+|[.-]+$/g, ""))
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

export function heuristicScore(listing: Listing, profile: Profile): { score: number; reason: string } {
  const haystack = new Set(tokens(`${listing.title} ${listing.description}`));
  const skillHits = [...new Set(tokens(profile.skills))].filter((t) => haystack.has(t));
  const jobHits = [...new Set(tokens(profile.desiredJob))].filter((t) => haystack.has(t));
  const langHits = [...new Set(tokens(profile.languages))].filter((t) => haystack.has(t));

  const text = `${listing.title} ${listing.description}`.toLowerCase();
  const wantsPartTime = /part|student|flex|weekend|evening/i.test(`${profile.desiredJob} ${profile.availability}`);
  const isPartTime = /part-time|part time|student|flexible|weekend|working student|\b(8|10|12|16|20|24)\s?h/i.test(text);

  let score = 25 + skillHits.length * 12 + jobHits.length * 10 + langHits.length * 5;
  if (wantsPartTime && isPartTime) score += 15;
  score = Math.max(5, Math.min(95, score));

  const parts: string[] = [];
  if (skillHits.length) parts.push(`uses your skills (${skillHits.slice(0, 3).join(", ")})`);
  if (jobHits.length) parts.push(`fits what you're looking for`);
  if (wantsPartTime && isPartTime) parts.push("hours fit your availability");
  if (langHits.length) parts.push(`asks for ${langHits.slice(0, 2).join(" & ")}`);
  const reason = parts.length
    ? `Keyword match: ${parts.join(", ")}.`
    : "Few overlaps with your profile, but it is nearby.";

  return { score, reason };
}
