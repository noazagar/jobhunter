import type { Profile } from "./types";

/** Extra words sent to the boards so an English chip also matches local postings. */
const LOCAL: Record<string, Record<string, string[]>> = {
  hr: {
    "part-time": ["honorarno", "nepuno radno vrijeme"],
    student: ["studentski posao", "praksa"],
    internship: ["praksa", "pripravništvo"],
    junior: ["junior"],
    weekend: ["vikend"],
    freelance: ["honorarno"],
  },
  at: {
    "part-time": ["Teilzeit", "geringfügig"],
    student: ["Werkstudent", "Studentenjob"],
    internship: ["Praktikum"],
    junior: ["Junior"],
    weekend: ["Wochenende"],
  },
  de: {
    "part-time": ["Teilzeit"],
    student: ["Werkstudent"],
    internship: ["Praktikum"],
    junior: ["Junior"],
    weekend: ["Wochenende"],
  },
  ch: {
    "part-time": ["Teilzeit"],
    student: ["Werkstudent"],
    internship: ["Praktikum"],
  },
  cz: {
    "part-time": ["brigáda"],
    student: ["brigáda"],
    internship: ["stáž"],
    junior: ["junior"],
  },
  sk: {
    "part-time": ["brigáda"],
    student: ["brigáda"],
    internship: ["stáž"],
  },
  pl: {
    student: ["staż"],
    internship: ["staż"],
    "part-time": ["niepełny etat"],
  },
  si: {
    student: ["študentsko delo"],
    internship: ["praksa"],
  },
  hu: {
    "part-time": ["részmunkaidő"],
    student: ["diákmunka"],
    internship: ["gyakornok"],
  },
  fr: {
    "part-time": ["temps partiel"],
    student: ["étudiant"],
    internship: ["stage"],
  },
  es: {
    "part-time": ["media jornada"],
    student: ["estudiante"],
    internship: ["prácticas"],
  },
  it: {
    "part-time": ["part time"],
    student: ["studente"],
    internship: ["tirocinio"],
  },
};

export function splitTerms(keywords: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of keywords.split(/[,/]|\s+OR\s+/i)) {
    const term = raw.trim();
    const key = term.toLowerCase();
    if (!term || seen.has(key)) continue;
    seen.add(key);
    out.push(term);
  }
  return out;
}

export function hasTerm(keywords: string, term: string): boolean {
  return splitTerms(keywords).some((t) => t.toLowerCase() === term.toLowerCase());
}

/** Add the term, or remove it if it is already one of the chosen terms. */
export function toggleTerm(keywords: string, term: string): string {
  const terms = splitTerms(keywords);
  const next = hasTerm(keywords, term) ? terms.filter((t) => t.toLowerCase() !== term.toLowerCase()) : [...terms, term];
  return next.join(", ");
}

function quote(term: string): string {
  return term.includes(" ") ? `"${term}"` : term;
}

export interface BoardQuery {
  /** Boolean query for LinkedIn and Indeed. Empty when the search is broad. */
  query: string;
  /** One word per chosen term, for boards that do not understand OR/AND. */
  plain: string;
  /** No terms were chosen, so the boards are asked for recent jobs in the area. */
  broad: boolean;
}

/**
 * No terms: a wide search.
 * One term: that idea, plus the local words for it.
 * Several terms: each extra term narrows the list. Local words only stand in for the same term.
 */
export function boardQuery(keywords: string, countryCode: string): BoardQuery {
  const terms = splitTerms(keywords).slice(0, 6);
  if (!terms.length) return { query: "", plain: "", broad: true };

  const groups = terms.map((term) => {
    const words = [term, ...(LOCAL[countryCode]?.[term.toLowerCase()] ?? [])];
    const unique = words.filter((word, i) => words.findIndex((w) => w.toLowerCase() === word.toLowerCase()) === i);
    return { term, words: unique.slice(0, 3) };
  });

  const query = groups
    .map((group) => (group.words.length > 1 ? `(${group.words.map(quote).join(" OR ")})` : quote(group.words[0])))
    .join(" AND ");
  const plain = groups.map((group) => group.words[1] ?? group.words[0]).join(" ");
  return { query, plain, broad: false };
}

const ROLE_HINTS: { term: string; when: RegExp }[] = [
  { term: "student", when: /student|studij|werkstudent|brigád|diák/i },
  { term: "internship", when: /intern|praktikum|praksa|stáž|stage|tirocin|gyakornok/i },
  { term: "junior", when: /\bjunior\b|entry[- ]level/i },
  { term: "part-time", when: /part[- ]?time|teilzeit|honorar|\d+\s*h\/week|hours?\s*\/\s*week/i },
  { term: "weekend", when: /weekend|evening|wochenende|vikend/i },
  { term: "freelance", when: /freelance|contractor/i },
];

/** Terms the profile already points at, which are not in the search box yet. */
export function profileSuggestions(profile: Profile, keywords: string): string[] {
  const blob = `${profile.desiredJob}\n${profile.skills}\n${profile.availability}\n${profile.background}`;
  const ideas: string[] = [];
  const add = (term: string) => {
    if (!term || hasTerm(keywords, term) || ideas.some((i) => i.toLowerCase() === term.toLowerCase())) return;
    ideas.push(term);
  };
  for (const hint of ROLE_HINTS) if (hint.when.test(blob)) add(hint.term);
  for (const skill of profile.skills.split(/[,;\n]/)) {
    const term = skill.trim();
    if (term.length > 2 && term.length < 28) add(term);
    if (ideas.length >= 6) break;
  }
  return ideas.slice(0, 6);
}
