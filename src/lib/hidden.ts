import sample from "@/data/sample-hidden.json";
import type { HiddenBusiness, Profile } from "./types";

export const HIDDEN_CATEGORIES: { id: string; label: string }[] = [
  { id: "cafe", label: "Cafés" },
  { id: "restaurant", label: "Restaurants" },
  { id: "bar", label: "Bars" },
  { id: "hotel", label: "Hotels" },
  { id: "retail", label: "Retail shops" },
  { id: "supermarket", label: "Supermarkets" },
  { id: "gym", label: "Gyms" },
  { id: "cinema", label: "Cinemas" },
  { id: "office", label: "Offices" },
];

const CATEGORY_IDS = new Set(HIDDEN_CATEGORIES.map((c) => c.id));

export function isHiddenCategory(id: string): boolean {
  return CATEGORY_IDS.has(id);
}

function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Sample employers inside the radius. No network call. */
export function hiddenNear(center: { lat: number; lng: number }, radiusKm: number, categories: string[]): HiddenBusiness[] {
  const wanted = new Set(categories);
  return (sample as Omit<HiddenBusiness, "distanceKm">[])
    .filter((b) => wanted.has(b.categoryId) && b.hiringSignal !== "none")
    .map((b) => ({ ...b, distanceKm: Math.round(km(center, b) * 10) / 10 }))
    .filter((b) => b.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm || b.confidence - a.confidence);
}

/** Speculative email. Only profile fields plus the business name and the evidence line already on the card. */
export function speculativeEmail(
  business: Pick<HiddenBusiness, "name" | "category" | "evidence" | "hiringSignal">,
  profile: Profile,
): { subject: string; body: string } {
  const stated = (value: string) => value.trim() || "not stated";
  const ask =
    business.hiringSignal === "explicit"
      ? `The note I have is: ${business.evidence} I am asking whether a position is actually open.`
      : "I did not find a posted listing. I am asking whether any position is open.";
  return {
    subject: `Question about work at ${business.name}`,
    body: [
      "Hello,",
      "",
      `I am writing to ${business.name} (${business.category}).`,
      ask,
      "",
      `Looking for: ${stated(profile.desiredJob)}`,
      `Availability: ${stated(profile.availability)}`,
      `Languages: ${stated(profile.languages)}`,
      `Skills: ${stated(profile.skills)}`,
      "",
      "Background, only what I wrote myself:",
      profile.background.trim() || "I have not added a background yet.",
      "",
      "Would you tell me if any position is open?",
      "",
      "Thank you",
    ].join("\n"),
  };
}
