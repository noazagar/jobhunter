import type { Listing, Profile } from "./types";

const STOPWORDS = new Set([
  "and", "or", "the", "a", "an", "of", "to", "in", "for", "with", "on", "at", "job", "jobs", "ideally",
  "i", "my", "me", "am", "is", "be", "work", "want", "looking", "some", "any", "per", "week",
  "und", "oder", "der", "die", "das", "ein", "eine", "mit", "für", "von", "im", "am", "zu", "ich",
]);

// English profile terms -> German equivalents found in Austrian/German listings.
const SYNONYMS: Record<string, string[]> = {
  "part-time": ["teilzeit", "geringfügig", "part-time"],
  student: ["student", "studierende", "studentenjob", "werkstudent", "werkstudent:in", "praktikum"],
  german: ["deutsch", "deutschkenntnisse", "german"],
  english: ["englisch", "english", "englischkenntnisse"],
  developer: ["developer", "entwickler", "softwareentwickler", "engineer", "programmieren"],
  support: ["support", "kundenservice", "kundenbetreuung", "customer"],
  customer: ["kundenservice", "kundenbetreuung", "customer"],
  barista: ["barista", "café", "kaffee"],
  marketing: ["marketing", "social", "content"],
};

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9+#.:\u00c0-\u024f-]+/)
    .map((t) => t.replace(/^[.:-]+|[.:-]+$/g, ""))
    .filter((t) => t.length > 1 && !STOPWORDS.has(t));
}

export function heuristicScore(listing: Listing, profile: Profile): { score: number; reason: string } {
  const text = `${listing.title} ${listing.description} ${listing.employmentType ?? ""}`.toLowerCase();
  const hay = new Set(tokens(text));
  const hits = (terms: string[]) =>
    [...new Set(terms)].filter((t) => (SYNONYMS[t] ?? [t]).some((v) => hay.has(v) || (v.length > 5 && text.includes(v))));

  const skillHits = hits(tokens(profile.skills));
  const jobHits = hits(tokens(profile.desiredJob));
  const langHits = hits(tokens(profile.languages).filter((t) => !/^[abc][12]$/.test(t)));

  const wantsPartTime = /part|student|flex|weekend|evening|teilzeit|geringf|nebenjob|werkstudent|abend|wochenende/i.test(
    `${profile.desiredJob} ${profile.availability}`,
  );
  const isPartTime =
    /part-time|part time|teilzeit|geringfügig|student|studierende|werkstudent|flexib|wochenend|weekend|aushilfe|\b(8|10|12|15|16|20|24|25)\s?(h|std)/i.test(
      text,
    );

  let score = 25 + skillHits.length * 12 + jobHits.length * 8 + langHits.length * 5;
  if (wantsPartTime && isPartTime) score += 15;
  score = Math.max(5, Math.min(95, score));

  const parts: string[] = [];
  if (skillHits.length) parts.push(`uses your skills (${skillHits.slice(0, 3).join(", ")})`);
  if (jobHits.length) parts.push("fits what you're looking for");
  if (wantsPartTime && isPartTime) parts.push("hours fit your availability");
  if (langHits.length) parts.push(`asks for ${langHits.slice(0, 2).join(" & ")}`);
  const reason = parts.length
    ? `Keyword match: ${parts.join(", ")}.`
    : "Few overlaps with your profile, but it is nearby.";

  return { score, reason };
}
