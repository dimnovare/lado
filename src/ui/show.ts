import { showCode, showDate, showKg } from "@/core/clean";
import { isWeight, type FieldKey } from "@/core/fields";
import { countryName, type Lang } from "@/text";

/** A value the way people read it. */
export function show(field: FieldKey, v: string | number | null, lang: Lang): string {
  if (v === null) return "";
  if (field === "date") return showDate(String(v));
  if (isWeight(field)) return showKg(Number(v));
  if (field === "wasteCode") return showCode(String(v));
  return field === "fromCountry" || field === "toCountry" ? countryName(String(v), lang) : String(v);
}

/** Values that stand for every row, the way a person would type them. A country stays a code, because it is chosen from a list. */
export const shownSame = (same: Partial<Record<FieldKey, string>>) => Object.fromEntries(Object.entries(same).map(([f, v]) => [f, f === "wasteCode" ? showCode(v) : v]));
/** A weight with its unit, for lines without a heading. */
export const showWeight = (kg: number, lang: Lang) => `${showKg(kg)}\u00a0${lang === "ru" ? "кг" : "kg"}`;
