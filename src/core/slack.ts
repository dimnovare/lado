// How far two weights may be apart before a person hears about it. Two scales never show the same number.

import { partyKey } from "./cards";
import type { Cell } from "./clean";

/** kg: kilograms. pct: hundredths of a percent of the load, so 50 is half a percent. The larger of the two counts. */
export type Slack = { kg: number; pct: number };
/** usual: for everybody. own: agreed with one company, under the key of its name. */
export type Slacks = { usual: Slack; own: Map<string, Slack> };

export const MOST = { kg: 5000, pct: 1000 };
export const allowed = (s: Slack, weight: number) => Math.max(s.kg, Math.floor((weight * s.pct) / 10_000));
export const slackFor = (all: Slacks, name: string | null): Slack => (name && all.own.get(partyKey(name))) || all.usual;

/** A load whose receiver weighed more or less than was loaded, further apart than allowed. A difference somebody has seen and left so is quiet, until one of the two weights changes. */
export type Off = { differ: number; limit: number };
export function offOf(l: { kg: number | null; there: number | null; offOk: number | null; planned: boolean; receiver: string | null }, all: Slacks): Off | null {
  if (l.planned || !l.kg || !l.there) return null;
  const differ = l.there - l.kg, limit = allowed(slackFor(all, l.receiver), l.kg);
  return Math.abs(differ) > limit && differ !== l.offOk ? { differ, limit } : null;
}

/** "0,5", "0.5 %" and "1" in hundredths of a percent. Nothing typed is nothing allowed. null: not understood, or too much. */
export function cleanPct(v: Cell): number | null {
  const s = String(v ?? "").replace(/[\s%\u00a0]/g, "").replace(",", ".");
  if (!s) return 0;
  const n = /^\d{1,2}(\.\d{1,2})?$/.test(s) ? Math.round(Number(s) * 100) : NaN;
  return n <= MOST.pct ? n : null;
}
export function cleanSlackKg(v: Cell): number | null {
  const s = String(v ?? "").replace(/[\s\u00a0]|kg|кг/gi, "");
  const n = !s ? 0 : /^\d{1,4}$/.test(s) ? Number(s) : NaN;
  return n <= MOST.kg ? n : null;
}
export const showPct = (pct: number, lang: string) => new Intl.NumberFormat(lang === "ru" ? "ru-RU" : lang === "et" ? "et-EE" : "en-IE", { maximumFractionDigits: 2 }).format(pct / 100);
