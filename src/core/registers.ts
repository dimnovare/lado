// Which register needs which load, and what has to be known before the load can go there.
// Sources: the register fact files of November 2026 (Riigi Teataja, KEMIT, VVD, the DIWASS regulation).

import type { FieldKey, LoadValues } from "./fields";
import { inEu } from "./places";

export const REGISTERS = ["PISTRIK", "KOTKAS", "APUS", "DIWASS", "PAKIS"] as const;
export type Register = (typeof REGISTERS)[number];
export const isRegister = (r: unknown): r is Register => REGISTERS.includes(r as Register);

/** How data gets into the register once that part is built. */
export const WAY: Record<Register, "api" | "plugin" | "file"> = { PISTRIK: "api", KOTKAS: "plugin", APUS: "api", DIWASS: "api", PAKIS: "file" };

export const PISTRIK_FROM = "2027-01-01"; // mandatory for transport inside Estonia
export const DIWASS_FROM = "2027-09-01"; // mandatory for Annex VII between EU countries

const WHO_WHERE: FieldKey[] = ["date", "sender", "fromPlace", "receiver", "toPlace", "wasteCode", "kg", "carrier"];
export const NEEDS: Record<Register, FieldKey[]> = {
  PISTRIK: [...WHO_WHERE, "truck"],
  KOTKAS: [...WHO_WHERE, "material"],
  APUS: [...WHO_WHERE, "truck"],
  DIWASS: [...WHO_WHERE, "material"],
  PAKIS: ["wasteCode", "kg"],
};

/** Without these nobody can say which register a load belongs to. */
export const ROUTE: FieldKey[] = ["date", "fromCountry", "toCountry"];
export const routeKnown = (l: LoadValues) => ROUTE.every((f) => l[f] !== null);

/** off: the company does not use the register. button and self wait for the connection; until then a person copies. */
export type How = "hand" | "button" | "self" | "off";
export const HOWS: Record<"api" | "plugin" | "file", How[]> = { api: ["hand", "button", "self", "off"], plugin: ["hand", "button", "off"], file: ["hand", "off"] };
/** What has to be done before a register can be connected. "lado" is done once for everybody, the rest by each company. */
export const STEPS: Record<Register, { key: string; by: "lado" | "you" }[]> = {
  PISTRIK: [{ key: "xtee", by: "lado" }, { key: "key", by: "you" }, { key: "provider", by: "you" }, { key: "test", by: "lado" }],
  APUS: [{ key: "contract", by: "you" }, { key: "form", by: "you" }, { key: "scenarios", by: "lado" }, { key: "live", by: "you" }],
  DIWASS: [{ key: "login", by: "you" }, { key: "operator", by: "you" }, { key: "apikey", by: "you" }, { key: "test", by: "lado" }],
  KOTKAS: [{ key: "plugin", by: "lado" }, { key: "install", by: "you" }],
  PAKIS: [],
};

/** Registers that want this load one by one. PAKIS is a yearly file, see pakisYear. */
export function registersFor(l: LoadValues): Exclude<Register, "PAKIS">[] {
  if (!routeKnown(l)) return [];
  const { fromCountry: a, toCountry: b } = l, date = l.date!;
  const touches = (c: string) => a === c || b === c;
  const out: Exclude<Register, "PAKIS">[] = [];
  const diwass = a !== b && inEu(a) && inEu(b) && date >= DIWASS_FROM;
  if (a === "EE" && b === "EE") { if (date >= PISTRIK_FROM) out.push("PISTRIK"); }
  else if (touches("EE") && !diwass) out.push("KOTKAS");
  if (touches("LV")) out.push("APUS");
  if (diwass) out.push("DIWASS");
  return out;
}

/** Packaging waste that touches Estonia goes into the PAKIS file of its year. */
export const pakisYear = (l: LoadValues): number | null =>
  l.date && l.wasteCode?.startsWith("1501") && (l.fromCountry === "EE" || l.toCountry === "EE") ? Number(l.date.slice(0, 4)) : null;
