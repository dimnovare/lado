// A paper is a photo, a scan, a PDF or a letter that belongs to a load. This file says what kind it is, which load it fits, and where it differs.

import { partyKey, PARTY_FIELDS } from "./cards";
import { cleanDate } from "./clean";
import { FIELD_KEYS, type FieldKey, type LoadValues } from "./fields";
import { plain } from "./places";

export const PAPER_KINDS = ["note", "annex", "ticket", "invoice", "other"] as const;
export type PaperKind = (typeof PAPER_KINDS)[number];
export const isPaperKind = (k: unknown): k is PaperKind => PAPER_KINDS.includes(k as PaperKind);

/** One value read from a paper: what it says, the words it was read from, and whether the reader was sure. */
export type Read = { value: string; quote: string; sure: boolean };
/** by: who read it. lado: LADO itself, from a file made by a program. service: the reading service. example: a practice paper whose reading was prepared in advance. */
export type Found = { by: "lado" | "service" | "example"; values: Partial<Record<FieldKey, Read>> };

const KIND_WORDS: [PaperKind, RegExp][] = [
  ["annex", /\bannex vii\b|\bvii lisa\b|\blisa vii\b|\bvii pielikum|приложени\S* vii/],
  ["invoice", /\b(invoice|arve|rēķins|rekins|faktura|rechnung)\b|счет/],
  ["ticket", /\b(weighing|weighbridge|weight ticket|kaalukaart|kaalusedel|kaalutõend|kaalutoend|svēršan\S*|sversan\S*|wiegeschein)\b|взвешив|весов/],
  ["note", /\b(cmr|consignment|saateleht|pavadzīme|pavadzime|waybill)\b|накладн/],
];
/** A guess from the file name and from the words inside. A person or the reader can say better. */
export function kindOf(...texts: string[]): PaperKind {
  const s = ` ${texts.join(" ").toLowerCase().replace(/ё/g, "е").replace(/[\s_-]+/g, " ")} `;
  return KIND_WORDS.find(([, w]) => w.test(s))?.[0] ?? "other";
}

/** Whether a paper may show prices, whatever it was taken for. A guess of the kind is good enough for a heading, not for deciding who may open it. */
const PRICES = /invoice|(^|[^\p{L}])arve|rēķin|rekin|fa[ck]tur|rechnung|s[aą]skait|lasku|счет|оплат|цена|стоимост|käibemaks|\biban\b|\bvat\b|\bpvn\b|\bндс\b|€|(^|[^\p{L}])eur([^\p{L}]|$)/u;
export const mayShowPrices = (...texts: string[]) => PRICES.test(texts.join(" ").toLowerCase().replace(/ё/g, "е").replace(/_/g, " "));

const squash = (s: string) => s.toUpperCase().replace(/[^\p{L}\p{N}]/gu, "");
/** Dates are taken out first, so that "2027" in a date is never mistaken for a load number. */
function tokens(text: string): Set<string> {
  const bare = text.replace(/\b\d{4}[-_.]\d{1,2}[-_.]\d{1,2}\b|\b\d{1,2}[-_.]\d{1,2}[-_.](\d{4}|\d{2})\b/g, " ").replace(/\.(pdf|jpe?g|png|webp|eml|msg|txt)\b/gi, " ");
  return new Set(bare.split(/[^\p{L}\p{N}-]+/u).flatMap((w) => [w, ...w.split("-")]).map(squash).filter(Boolean));
}
/** A number that can be told from a year or from a page number. */
const telling = (ref: string) => { const r = squash(ref); return r.length >= 4 && /\d/.test(r) && !/^(19|20)\d\d$/.test(r); };

export type Clue = "ref" | "ticket" | "truck" | "date" | "kg" | "trailer";
export type Likely<L> = { load: L; clues: Clue[]; score: number };
const WORTH: Record<Clue, number> = { ref: 6, ticket: 6, kg: 3, truck: 2, date: 2, trailer: 1 };

/** The loads this paper may belong to, the most likely first. text is everything known about it: its name and the words inside. */
export function likely<L extends LoadValues>(text: string, found: Found | null, loads: L[]): Likely<L>[] {
  const words = tokens(text), flat = squash(text), v = found?.values ?? {};
  const dates = new Set([...text.matchAll(/\b(\d{4}-\d\d-\d\d|\d{1,2}[./]\d{1,2}[./]\d{4})\b/g)].map((m) => cleanDate(m[1])));
  const read = (f: FieldKey, x: string | number | null) => x !== null && v[f] !== undefined && squash(v[f]!.value) === squash(String(x));
  return loads.map((load) => {
    const clues: Clue[] = [];
    if (load.ref && (read("ref", load.ref) || (telling(load.ref) && words.has(squash(load.ref))))) clues.push("ref");
    if (load.ticket && (read("ticket", load.ticket) || (telling(load.ticket) && words.has(squash(load.ticket))))) clues.push("ticket");
    if (load.truck && (read("truck", load.truck) || (squash(load.truck).length >= 5 && flat.includes(squash(load.truck))))) clues.push("truck");
    if (load.trailer && (read("trailer", load.trailer) || (squash(load.trailer).length >= 5 && flat.includes(squash(load.trailer))))) clues.push("trailer");
    if (load.date && (v.date?.value === load.date || dates.has(load.date))) clues.push("date");
    if (load.kg && (read("kg", load.kg) || new RegExp(`(^|\\D)${String(load.kg).replace(/\B(?=(\d{3})+(?!\d))/g, "[\\s.,']?")}(\\D|$)`).test(text))) clues.push("kg");
    return { load, clues, score: clues.reduce((n, c) => n + WORTH[c], 0) };
  }).filter((x) => x.score >= 3).sort((a, b) => b.score - a.score).slice(0, 4);
}

/** Only a number of one single load puts a paper to it without asking. Two loads with that number, or none, and a person is asked. */
export function certain<L extends LoadValues>(text: string, found: Found | null, loads: L[]): L | null {
  const sure = likely(text, found, loads).filter((x) => (x.clues.includes("ref") && (!found?.values.ref || found.values.ref.sure)) || x.clues.includes("ticket"));
  return sure.length === 1 ? sure[0].load : null;
}

/** Names of one company may be written in many ways, and a material is never written the same twice. */
const alike = (f: FieldKey, a: string, b: string) => (PARTY_FIELDS.some((p) => p === f) ? partyKey(a) === partyKey(b) : plain(a) === plain(b));
export type Difference = { field: FieldKey; paper: Read; table: string | null };
export function differences(found: Found | null, load: LoadValues): Difference[] {
  return FIELD_KEYS.flatMap((field) => {
    const paper = found?.values[field], table = load[field] === null ? null : String(load[field]);
    if (!paper || (table !== null && (field === "material" || alike(field, paper.value, table)))) return [];
    return [{ field, paper, table }];
  });
}
