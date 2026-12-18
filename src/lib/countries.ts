/** Countries offered in the Remote picker (lowercase ISO 3166-1 alpha-2). */
export const COUNTRY_CODES = [
  "at", "de", "ch", "it", "si", "hu", "cz", "sk", "hr", "pl", "nl", "be", "lu", "fr", "es", "pt",
  "ie", "gb", "dk", "se", "no", "fi", "ee", "ro", "bg", "gr", "us", "ca", "au",
] as const;

const en = new Intl.DisplayNames(["en"], { type: "region" });
const de = new Intl.DisplayNames(["de"], { type: "region" });

export const countryName = (code: string) => en.of(code.toUpperCase()) ?? code.toUpperCase();
export const countryNameDe = (code: string) => de.of(code.toUpperCase()) ?? code.toUpperCase();

export const MAX_EXTRA_COUNTRIES = 4;
