// GoEat ZMA — Dịch dự phòng tên ca / giờ ăn (Ca 1, Ca trưa, Ca V808 khối sản xuất, Ca V814 + Tăng ca…) khi backend chưa có bản dịch riêng trong DB.
import type { Locale } from "./types";

const EXACT_MAP: Record<string, { en: string; de: string }> = {
  "ca sáng": { en: "Morning shift", de: "Frühschicht" },
  "bữa sáng": { en: "Breakfast", de: "Frühstück" },
  "ca trưa": { en: "Lunch shift", de: "Mittagsschicht" },
  "bữa trưa": { en: "Lunch", de: "Mittagessen" },
  "ca chiều": { en: "Afternoon shift", de: "Spätschicht" },
  "bữa chiều": { en: "Afternoon meal", de: "Nachmittag" },
  "ca tối": { en: "Evening shift", de: "Abendschicht" },
  "bữa tối": { en: "Dinner", de: "Abendessen" },
  "ca đêm": { en: "Night shift", de: "Nachtschicht" },
  "bữa đêm": { en: "Night meal", de: "Nachtessen" },
  "tăng ca": { en: "Overtime", de: "Überstunden" },
  "ca chính": { en: "Main shift", de: "Hauptschicht" },
};

const PHRASE_RULES: Array<[RegExp, { en: string; de: string }]> = [
  [/khối\s+sản\s+xuất/gi, { en: "Production", de: "Produktion" }],
  [/khối\s+văn\s+phòng/gi, { en: "Office", de: "Büro" }],
  [/sản\s+xuất/gi, { en: "Production", de: "Produktion" }],
  [/văn\s+phòng/gi, { en: "Office", de: "Büro" }],
  [/tăng\s+ca/gi, { en: "Overtime", de: "Überstunden" }],
];

export function localizeShiftName(name: string | null | undefined, locale: Locale): string {
  if (!name) return "";
  if (locale === "vi") return name;
  const trimmed = name.trim();
  const exact = EXACT_MAP[trimmed.toLowerCase()];
  if (exact) return exact[locale];

  const word = locale === "de" ? "Schicht" : "Shift";
  let out = trimmed.replace(/^ca\s+/i, `${word} `);
  for (const [pattern, rep] of PHRASE_RULES) {
    out = out.replace(pattern, rep[locale]);
  }
  return out;
}
