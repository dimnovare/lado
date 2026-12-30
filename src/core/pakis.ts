// The yearly file for PAKIS: one certificate for each company that handed over packaging waste.
// Format: "Taaskasutustõendite CSV impordivormi nõuded" v1.5, seven columns, semicolons, decimal comma, tonnes.

import { partyKey, type Cards } from "./cards";
import type { Standing } from "./check";
import { openIn } from "./check";
import { pakisYear } from "./registers";

/** Packaging codes PAKIS takes. Metal packaging has to be split into steel and other metals, which the waste code does not say. */
export const PACKAGING: Record<string, string> = { "150101": "15 01 01", "150102": "15 01 02", "150103": "15 01 03", "150107": "15 01 07" };
/** Which codes fit a material, as the PAKIS guide groups them. */
export const recoveryFor = (waste: string): Recovery[] => (waste === "150107" ? ["R5f", "R5k", "R5m"] : ["R1", "R3k", "R3m", "R3o"]);
export const RECOVERY = ["R1", "R3k", "R3m", "R3o", "R4", "R4k", "R5f", "R5k", "R5m", "R5o"] as const;
export type Recovery = (typeof RECOVERY)[number];

export type PakisLine = { name: string; code: string | null; waste: string; kg: number; recovery: string | null };
export type PakisReport = { year: number; lines: PakisLine[]; /** loads left out, and why */ left: { open: number; material: number }; ready: boolean };

export const pakisYears = (loads: Standing[]) => [...new Set(loads.map(pakisYear).filter((y) => y !== null))].sort((a, b) => b - a);

export function pakisReport(loads: Standing[], year: number, cards: Cards, recovery: Record<string, string>): PakisReport {
  const lines = new Map<string, PakisLine>(), left = { open: 0, material: 0 };
  for (const l of loads) {
    if (pakisYear(l) !== year) continue;
    if (!l.sender || l.kg === null || openIn(l).some((q) => q.field === "kg")) { left.open++; continue; }
    if (!PACKAGING[l.wasteCode!]) { left.material++; continue; }
    const key = `${partyKey(l.sender)}|${l.wasteCode}`;
    const line = lines.get(key) ?? { name: l.sender, code: cards.get(partyKey(l.sender))?.code ?? null, waste: l.wasteCode!, kg: 0, recovery: recovery[l.wasteCode!] ?? null };
    line.kg += l.kg;
    lines.set(key, line);
  }
  // PAKIS wants the lines of one certificate one after another.
  const all = [...lines.values()].sort((a, b) => a.name.localeCompare(b.name) || a.waste.localeCompare(b.waste));
  return { year, lines: all, left, ready: all.length > 0 && all.every((l) => l.code && l.recovery) };
}

export const pakisFile = (r: PakisReport) =>
  "\ufeff" + ["Tõendi number;Aasta;PE registrikood;Pakendimaterjal;Taaskasutatud kogus (t);Taaskasutustoiming;Periood", ...r.lines.map((l) => ["", r.year, l.code, PACKAGING[l.waste], (l.kg / 1000).toFixed(3).replace(".", ","), l.recovery, ""].join(";"))].join("\r\n") + "\r\n";
