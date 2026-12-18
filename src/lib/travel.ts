/** Brisk walking pace used only as a plain-language estimate of the straight-line radius. */
const WALK_KMH = 5;
const BIKE_KMH = 15;

export function formatKm(km: number): string {
  const n = Math.round(km * 100) / 100;
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(2).replace(/0$/, "");
}

/** Straight-line estimate. Streets make a real walk a bit longer. */
export function travelLabel(km: number): string {
  const walkMin = Math.round((km / WALK_KMH) * 60);
  if (walkMin <= 75) return walkMin < 1 ? "under 1 min walk" : `about ${walkMin} min walk`;
  const bikeMin = Math.round((km / BIKE_KMH) * 60);
  if (bikeMin < 60) return `about ${bikeMin} min bike`;
  const hours = bikeMin / 60;
  return `about ${hours < 10 ? hours.toFixed(1) : Math.round(hours)} h bike`;
}

export const RADIUS_PRESETS = [
  { km: 1.25, label: "15 min walk" },
  { km: 2.5, label: "30 min walk" },
  { km: 5, label: "1 h walk" },
];
