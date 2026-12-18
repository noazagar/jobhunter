import type { LatLng } from "./geo";

export interface District {
  number: number;
  name: string;
  postalCode: string;
  center: LatLng;
}

export const VIENNA_CENTER: LatLng = { lat: 48.2085, lng: 16.3731 };

export const DISTRICTS: District[] = [
  { number: 1, name: "Innere Stadt", postalCode: "1010", center: { lat: 48.2085, lng: 16.3721 } },
  { number: 2, name: "Leopoldstadt", postalCode: "1020", center: { lat: 48.2167, lng: 16.4 } },
  { number: 3, name: "Landstraße", postalCode: "1030", center: { lat: 48.1986, lng: 16.3948 } },
  { number: 4, name: "Wieden", postalCode: "1040", center: { lat: 48.192, lng: 16.37 } },
  { number: 5, name: "Margareten", postalCode: "1050", center: { lat: 48.188, lng: 16.355 } },
  { number: 6, name: "Mariahilf", postalCode: "1060", center: { lat: 48.1955, lng: 16.348 } },
  { number: 7, name: "Neubau", postalCode: "1070", center: { lat: 48.202, lng: 16.348 } },
  { number: 8, name: "Josefstadt", postalCode: "1080", center: { lat: 48.211, lng: 16.347 } },
  { number: 9, name: "Alsergrund", postalCode: "1090", center: { lat: 48.225, lng: 16.355 } },
  { number: 10, name: "Favoriten", postalCode: "1100", center: { lat: 48.155, lng: 16.382 } },
  { number: 11, name: "Simmering", postalCode: "1110", center: { lat: 48.17, lng: 16.43 } },
  { number: 12, name: "Meidling", postalCode: "1120", center: { lat: 48.175, lng: 16.33 } },
  { number: 13, name: "Hietzing", postalCode: "1130", center: { lat: 48.177, lng: 16.28 } },
  { number: 14, name: "Penzing", postalCode: "1140", center: { lat: 48.205, lng: 16.27 } },
  { number: 15, name: "Rudolfsheim-Fünfhaus", postalCode: "1150", center: { lat: 48.196, lng: 16.325 } },
  { number: 16, name: "Ottakring", postalCode: "1160", center: { lat: 48.213, lng: 16.31 } },
  { number: 17, name: "Hernals", postalCode: "1170", center: { lat: 48.23, lng: 16.29 } },
  { number: 18, name: "Währing", postalCode: "1180", center: { lat: 48.232, lng: 16.325 } },
  { number: 19, name: "Döbling", postalCode: "1190", center: { lat: 48.25, lng: 16.34 } },
  { number: 20, name: "Brigittenau", postalCode: "1200", center: { lat: 48.24, lng: 16.375 } },
  { number: 21, name: "Floridsdorf", postalCode: "1210", center: { lat: 48.27, lng: 16.41 } },
  { number: 22, name: "Donaustadt", postalCode: "1220", center: { lat: 48.23, lng: 16.48 } },
  { number: 23, name: "Liesing", postalCode: "1230", center: { lat: 48.14, lng: 16.29 } },
];

const fold = (s: string) =>
  s
    .toLowerCase()
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

const VIENNA_RE = /\b(wien|vienna)\b/;

export const formatDistrict = (d: District) => `${d.number}., ${d.name}`;

/**
 * Resolves Vienna location strings such as "Wien 7. Bezirk (Neubau)", "Wien, 18. Bezirk, Währing",
 * "Wien,Meidling", "1070 Wien" or "Kohlmarkt 8-10, 1010, Wien" to a district without any network call.
 * Only pass location/address strings: the postal-code pattern would misfire on free text like salaries.
 */
export function resolveViennaDistrict(text: string | undefined | null): District | null {
  if (!text) return null;
  const t = fold(text);
  const postal = t.match(/\b1(0[1-9]|1\d|2[0-3])0\b/);
  if (postal) return DISTRICTS.find((d) => d.postalCode === postal[0]) ?? null;

  if (!VIENNA_RE.test(t)) return null;
  const bezirk = t.match(/\b0?([1-9]|1\d|2[0-3])\.\s*(bezirk|district)/);
  if (bezirk) return DISTRICTS[Number(bezirk[1]) - 1];
  if (/innenstadt|city centre|city center/.test(t)) return DISTRICTS[0];
  return DISTRICTS.find((d) => t.includes(fold(d.name))) ?? null;
}

export const mentionsVienna = (text: string | undefined | null) => !!text && VIENNA_RE.test(fold(text));
