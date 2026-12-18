import type { CvDraft, Listing, Profile } from "./types";

const STOP = new Set([
  "and", "or", "the", "a", "an", "of", "to", "in", "for", "with", "on", "at", "job", "jobs", "your", "you", "our",
  "we", "are", "is", "be", "this", "that", "from", "will", "have", "has", "not", "but", "about", "role", "work",
  "looking", "strongest", "overlap", "candidate", "interested", "position", "skill", "skills", "also", "into",
]);

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9+#]+/)
    .filter((t) => t.length > 3 && !STOP.has(t));
}

export function profileFacts(profile: Profile): string[] {
  const skills = profile.skills
    .split(/[,;\n]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 1)
    .map((s) => `Skill: ${s}`);
  const history = profile.background
    .split(/\n+|(?<=[.])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 1);
  const extras = [profile.languages && `Languages: ${profile.languages}`, profile.availability && `Availability: ${profile.availability}`, profile.desiredJob && `Looking for: ${profile.desiredJob}`].filter(
    (s): s is string => !!s,
  );
  return [...new Set([...history, ...skills, ...extras])];
}

function overlap(fact: string, jobTokens: Set<string>): number {
  return tokens(fact).filter((t) => jobTokens.has(t)).length;
}

function grounded(summary: string, corpus: string): boolean {
  const words = summary.toLowerCase().match(/[a-z][a-z0-9+#.]{3,}/g) ?? [];
  const hay = corpus.toLowerCase();
  return words.every((w) => STOP.has(w) || hay.includes(w));
}

async function grokSummary(facts: string[], job: string): Promise<string | null> {
  const key = process.env.XAI_API_KEY?.trim();
  if (!key) return null;
  try {
    const res = await fetch("https://api.x.ai/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "grok-4.7",
        temperature: 0,
        messages: [
          {
            role: "system",
            content:
              "Write one English sentence a candidate could say about themselves for this job. Use only the supplied facts. Do not add employers, dates, numbers, degrees, or skills that are not written in the facts.",
          },
          { role: "user", content: `Job:\n${job}\n\nFacts:\n${facts.map((f) => `- ${f}`).join("\n")}` },
        ],
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const text = data.choices?.[0]?.message?.content?.trim().replace(/^["']|["']$/g, "");
    if (!text || text.length > 400) return null;
    return text;
  } catch {
    return null;
  }
}

/** A CV arranged around one job, using only sentences and skills the user supplied. */
export async function draftCv(listing: Listing, profile: Profile): Promise<CvDraft> {
  const facts = profileFacts(profile);
  const jobText = `${listing.title}\n${listing.description}`;
  const jobTokens = new Set(tokens(jobText));
  const ranked = facts
    .map((fact) => ({ fact, score: overlap(fact, jobTokens) }))
    .sort((a, b) => b.score - a.score);
  const highlights = ranked.filter((f) => f.score > 0).slice(0, 8).map((f) => f.fact);
  const also = ranked.filter((f) => f.score === 0).slice(0, 8).map((f) => f.fact);

  const phrases = jobText
    .split(/[\n•;]+|(?<=[.])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 20 && s.length < 180);
  const profileBlob = facts.join(" ").toLowerCase();
  const looksRequired = /\b(must|required|requirement|experience|knowledge|proficien|familiar|degree|fluent|ability)\b/i;
  const leftOff = phrases
    .filter((phrase) => looksRequired.test(phrase))
    .filter((phrase) => overlap(phrase, new Set(tokens(profileBlob))) === 0)
    .slice(0, 5);

  const matchedSkills = highlights.filter((h) => h.startsWith("Skill:")).map((h) => h.slice(7));
  const fallback = matchedSkills.length
    ? `Interested in ${listing.title}. The overlap with your profile is ${matchedSkills.join(", ")}.`
    : `Interested in ${listing.title}. Your profile does not list a direct skill match, so nothing extra was added.`;

  const corpus = `${jobText}\n${facts.join("\n")}\n${fallback}`;
  const polished = await grokSummary(facts, `${listing.title} at ${listing.company}`);
  const summary = polished && grounded(polished, corpus) ? polished : fallback;

  const bullet = (lines: string[]) => (lines.length ? lines.map((l) => `- ${l}`).join("\n") : "- (none)");
  const letter = [
    `Hello,`,
    ``,
    `I am applying for the ${listing.title} role at ${listing.company}.`,
    summary,
    ``,
    `The closest points from my CV are:`,
    bullet(highlights),
    ``,
    profile.availability ? `Availability: ${profile.availability}` : "",
    profile.languages ? `Languages: ${profile.languages}` : "",
    ``,
    `I left off requirements that are not in my CV.`,
  ]
    .filter((line) => line !== "")
    .join("\n");

  return { summary, highlights, also, leftOff, letter };
}
