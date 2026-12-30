// Adding up: loads and kilograms by month, material, company, country or register.

import type { LoadValues } from "./fields";
import type { Register } from "./registers";

export const GROUP_BY = ["month", "material", "wasteCode", "sender", "receiver", "carrier", "fromCountry", "toCountry", "register"] as const;
export type GroupBy = (typeof GROUP_BY)[number];
export type Sum = { key: string | null; loads: number; kg: number; noWeight: number };

/** The biggest first, months in order. A load for two registers counts for both, so registers do not add up to the whole. */
export function group(loads: (LoadValues & { registers: Register[] })[], by: GroupBy): { all: Omit<Sum, "key">; groups: Sum[] } {
  const out = new Map<string | null, Sum>(), all = { loads: 0, kg: 0, noWeight: 0 };
  const add = (s: Omit<Sum, "key">, l: LoadValues) => { s.loads++; if (l.kg === null) s.noWeight++; else s.kg += l.kg; };
  for (const l of loads) {
    add(all, l);
    const keys = by === "month" ? [l.date?.slice(0, 7) ?? null] : by === "register" ? (l.registers.length ? l.registers : [null]) : [l[by]];
    for (const key of keys) { const s = out.get(key) ?? { key, loads: 0, kg: 0, noWeight: 0 }; add(s, l); out.set(key, s); }
  }
  const groups = [...out.values()].sort((a, b) => (by === "month" ? String(a.key ?? "").localeCompare(String(b.key ?? "")) : b.kg - a.kg || b.loads - a.loads));
  return { all, groups };
}
