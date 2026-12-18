import type { Profile } from "./types";

export interface CvSection {
  title: string;
  lines: string[];
}

export interface ComposedCv {
  headline: string;
  summary: string;
  sections: CvSection[];
  skills: string[];
  languages: string[];
  availability: string;
}

const EDUCATION = /\b(university|school|college|studied|study|degree|bachelor|master|gymnasium|student)\b/i;
const JOB = /\b(worked|shift|intern|barista|cashier|volunteer|built|project|employed)\b/i;
const SCHEDULE = /\b(hour|hours|weekend|evenings?|available|availability|per week|h\/week|mornings|nights)\b/i;
const LANGS = ["german", "english", "croatian", "french", "spanish", "italian", "turkish", "arabic", "russian", "polish", "hungarian", "serbian", "bosnian", "dutch"];
const SKILL_PHRASES: [string, string][] = [
  ["customer service", "Customer service"],
  ["typescript", "TypeScript"],
  ["javascript", "JavaScript"],
  ["react", "React"],
  ["python", "Python"],
  ["excel", "Excel"],
  ["sql", "SQL"],
  ["java", "Java"],
  ["css", "CSS"],
  ["html", "HTML"],
  ["node", "Node"],
  ["git", "Git"],
  ["barista", "Barista"],
  ["sales", "Sales"],
  ["photoshop", "Photoshop"],
];

function sentences(raw: string): string[] {
  return raw
    .split(/\n+/)
    .flatMap((part) => part.split(/(?<=[.!?])\s+/))
    .map((s) => s.trim())
    .filter((s) => s.length > 1);
}

function sentence(line: string): string {
  const clean = line.replace(/^(school|work|qualities|languages)\s*:\s*/i, "").trim();
  if (!clean) return "";
  return /[.!?]$/.test(clean) ? clean : `${clean}.`;
}

function findLanguages(raw: string): string[] {
  const found: string[] = [];
  for (const name of LANGS) {
    const match = raw.match(new RegExp(`\\b(${name})\\b(?:\\s*\\(((?:native|fluent|[ABC][12]))\\))?`, "i"));
    if (!match) continue;
    const label = match[1].charAt(0).toUpperCase() + match[1].slice(1).toLowerCase();
    const level = match[2]
      ? /^[abc][12]$/i.test(match[2])
        ? match[2].toUpperCase()
        : match[2].charAt(0).toUpperCase() + match[2].slice(1).toLowerCase()
      : "";
    found.push(level ? `${label} (${level})` : label);
  }
  return found;
}

function findSkills(raw: string): string[] {
  const hay = raw.toLowerCase();
  const named = SKILL_PHRASES.filter(([skill]) => hay.includes(skill)).map(([, label]) => label);
  const claimed = raw.match(/\b(?:i am good at|i know|skills?\s*:)\s+([^\n.]+)/gi) ?? [];
  for (const claim of claimed) {
    const rest = claim.replace(/^.*?:\s*|^(?:i am good at|i know)\s+/i, "");
    for (const part of rest.split(/[,;/]| and /i)) {
      const skill = part.trim().replace(/[.]+$/, "");
      if (skill.length > 1 && skill.length < 40) named.push(skill.charAt(0).toUpperCase() + skill.slice(1));
    }
  }
  return [...new Set(named)];
}

function headline(raw: string): string {
  const hay = raw.toLowerCase();
  const parts: string[] = [];
  if (/\bstudent\b/.test(hay)) parts.push("Student");
  const role = hay.match(/\b(barista|developer|designer|cashier|receptionist|tutor|waiter|cook|nurse|teacher)\b/);
  if (role) parts.push(role[1].charAt(0).toUpperCase() + role[1].slice(1));
  return parts.length ? parts.join(" and ") : "CV";
}

/** Turns free-form notes into a CV. Every line is one the user wrote. */
export function composeCv(raw: string): ComposedCv | null {
  const notes = raw.trim();
  if (notes.length < 12) return null;
  const lines = sentences(notes).map(sentence).filter(Boolean);
  if (!lines.length) return null;

  const education: string[] = [];
  const experience: string[] = [];
  const availability: string[] = [];
  const qualities: string[] = [];

  for (const line of lines) {
    if (SCHEDULE.test(line) && !JOB.test(line)) availability.push(line);
    else if (JOB.test(line)) experience.push(line);
    else if (EDUCATION.test(line)) education.push(line);
    else if (!/\bi speak\b/i.test(line)) qualities.push(line);
  }

  const skills = findSkills(notes);
  const languages = findLanguages(notes);
  const summaryParts = [...education.slice(0, 1), ...experience.slice(0, 1), ...qualities.slice(0, 1)];
  const summary = (summaryParts.length ? summaryParts : lines.slice(0, 2)).join(" ");

  const sections: CvSection[] = [
    { title: "Education", lines: education },
    { title: "Experience", lines: experience },
    { title: "Skills", lines: skills },
    { title: "Languages", lines: languages },
    { title: "Availability", lines: availability },
    { title: "Qualities", lines: qualities },
  ].filter((section) => section.lines.length > 0);

  return {
    headline: headline(notes),
    summary,
    sections,
    skills,
    languages,
    availability: availability[0]?.replace(/\.$/, "") ?? "",
  };
}

export function profileFromCv(cv: ComposedCv, current: Profile): Profile {
  const background = [cv.summary, "", ...cv.sections.flatMap((section) => [section.title, ...section.lines.map((line) => `- ${line}`), ""])]
    .join("\n")
    .trim();
  const skills = [...new Set([...cv.skills, ...current.skills.split(/[,;\n]/).map((s) => s.trim()).filter(Boolean)])];
  return {
    ...current,
    background,
    skills: skills.join(", "),
    languages: cv.languages.length ? cv.languages.join(", ") : current.languages,
    availability: cv.availability || current.availability,
  };
}
