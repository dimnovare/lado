// Turns what stands in a cell into the one form the main table keeps. Anything unclear comes back as null and is asked about.

import { KIND, type FieldKey } from "./fields";
import { countryOf, placeName, plain } from "./places";

export type Cell = string | number | boolean | Date | null | undefined;
export type Unit = "t" | "kg" | null;

const MONTHS = ["jan jaan янв", "feb veebr вев фев", "mar mär мар", "apr апр", "mai may maj май мая", "jun juun июн", "jul juul июл", "aug авг", "sep сен", "okt oct окт", "nov ноя", "dec dez dets дек"].map((m) => m.split(" ").map(plain));

const iso = (y: number, m: number, d: number) => {
  const x = new Date(Date.UTC(y, m - 1, d));
  return x.getUTCMonth() === m - 1 && x.getUTCDate() === d && y >= 2000 && y < 2100 ? x.toISOString().slice(0, 10) : null;
};
const fullYear = (y: string) => (y.length === 2 ? 2000 + Number(y) : Number(y));

export function cleanDate(v: Cell): string | null {
  if (v instanceof Date) return Number.isNaN(+v) ? null : iso(v.getUTCFullYear(), v.getUTCMonth() + 1, v.getUTCDate());
  if (typeof v === "number") return v > 36526 && v < 73050 ? new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10) : null; // the day number Excel keeps
  const s = String(v ?? "").trim();
  let m = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?:[T ].*)?$/.exec(s);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[-./](\d{1,2})[-./](\d{4}|\d{2})(?:[ ,].*)?$/.exec(s);
  if (m) return s.includes("/") && +m[2] > 12 ? iso(fullYear(m[3]), +m[1], +m[2]) : iso(fullYear(m[3]), +m[2], +m[1]);
  m = /^(\d{1,2})\s+(\p{L}+)\s+(\d{4})\b/u.exec(plain(s));
  const month = m && MONTHS.findIndex((names) => names.some((n) => m![2].startsWith(n))) + 1;
  return m && month ? iso(+m[3], month, +m[1]) : null;
}

/** "24 350", "24,35 t", "24.350,00" and 24.35 are the same load. */
export function cleanKg(v: Cell, unitOfColumn: Unit = null): number | null {
  let unit = unitOfColumn;
  let n: number;
  if (typeof v === "number") n = v;
  else {
    const m = /^([\d\s.,'’]+?)\s*(kg|кг|t|т|tn|tons?|tonnes?|тонн\w*)?\.?$/iu.exec(String(v ?? "").trim());
    if (!m) return null;
    if (m[2]) unit = /^(kg|кг)$/i.test(m[2]) ? "kg" : "t";
    let s = m[1].replace(/[\s'’]/g, "");
    const last = Math.max(s.lastIndexOf(","), s.lastIndexOf("."));
    if (last >= 0) {
      const mark = s[last], tail = s.length - last - 1, once = s.split(mark).length === 2;
      const thousands = !once || (tail === 3 && unit !== "t" && !/[.,]/.test(s.slice(0, last)));
      s = thousands ? s.replace(/[.,]/g, "") : s.slice(0, last).replace(/[.,]/g, "") + "." + s.slice(last + 1);
    }
    n = Number(s);
  }
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round((unit ?? (n < 100 ? "t" : "kg")) === "t" ? n * 1000 : n);
}

/** Six digits of the EU list of waste, "*" kept for hazardous waste. Excel likes to eat the first zero. */
export function cleanCode(v: Cell): string | null {
  const s = String(v ?? "").replace(/[\s.\-]/g, "");
  const m = /^(\d{5,6})(\*?)$/.exec(s);
  if (!m) return null;
  const code = m[1].padStart(6, "0"), chapter = +code.slice(0, 2);
  return chapter >= 1 && chapter <= 20 && code.slice(2, 4) !== "00" && code.slice(4) !== "00" ? code + m[2] : null;
}

export const cleanText = (v: Cell) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? "").replace(/\s+/g, " ").trim().slice(0, 200)) || null;

export function clean<K extends FieldKey>(field: K, v: Cell, unit: Unit = null): string | number | null {
  if (v === null || v === undefined || v === "") return null;
  switch (KIND[field]) {
    case "date": return cleanDate(v);
    case "kg": return cleanKg(v, unit);
    case "code": return cleanCode(v);
    case "country": return countryOf(String(v));
    case "plate": return cleanText(v)?.toUpperCase() ?? null;
    default: { const text = cleanText(v); return text && (field === "fromPlace" || field === "toPlace") ? placeName(text) : text; }
  }
}

/** "Netto, t" says tonnes, "Weight (kg)" says kilograms, "Netto" says nothing. */
export function unitIn(header: string): Unit {
  const w = plain(header).split(" ");
  if (w.some((x) => ["kg", "кг"].includes(x))) return "kg";
  if (w.some((x) => ["t", "т", "tn", "mt", "tonnes", "tons", "tonni", "tonnas", "тонн", "тонны"].includes(x))) return "t";
  return null;
}

export const showCode = (c: string) => c.replace(/^(\d\d)(\d\d)(\d\d)/, "$1 $2 $3");
export const showKg = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "\u00a0");
export const showDate = (d: string) => d.split("-").reverse().join(".");

/** A cell that only says "Total". A company called "Total Something" is not one. */
export const isTotal = (cell: unknown) => /^(grand total|sub ?total|total|sum|summa|kokku|kopā|kopa|итого|всего|razem|suma|viso|iš viso|gesamt)[\s:.]*$/iu.test(String(cell ?? "").trim());
