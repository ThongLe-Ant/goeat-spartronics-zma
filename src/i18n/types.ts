export type Locale = "vi" | "en" | "de";

export const DEFAULT_LOCALE: Locale = "vi";

export const LOCALE_LIST: readonly {
  code: Locale;
  short: string;
  label: string;
  nativeLabel: string;
  flag: string;
}[] = [
  { code: "vi", short: "VI", label: "Tiếng Việt", nativeLabel: "Tiếng Việt", flag: "🇻🇳" },
  { code: "en", short: "EN", label: "English", nativeLabel: "English", flag: "🇬🇧" },
  { code: "de", short: "DE", label: "Deutsch", nativeLabel: "Deutsch", flag: "🇩🇪" },
] as const;

export function isLocale(v: unknown): v is Locale {
  return v === "vi" || v === "en" || v === "de";
}
