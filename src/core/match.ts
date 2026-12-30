// Works out which column of a file is which field. Loads have one dictionary of words, a list of companies has another.

import { WORDS, type FieldKey } from "./fields";
import { cleanCode, cleanDate, type Cell } from "./clean";
import { plain } from "./places";

/** remembered: a person said so before. sure: the heading is a word we know. maybe: a person should look. */
export type How = "remembered" | "sure" | "maybe" | "person" | null;
export type Match<F extends string = FieldKey> = { field: F | null; how: How };
export type Table = { headers: string[]; rows: Cell[][] };

const UNITS = new Set(["kg", "кг", "t", "т", "tn", "mt"]);
export const headingKey = (h: string) => {
  const all = plain(h).split(" ").filter(Boolean), rest = all.filter((w) => !UNITS.has(w));
  return (rest.length ? rest : all).join(" ");
};

const text = (c: Cell) => (c instanceof Date ? "" : String(c ?? "").trim());
const share = (cells: Cell[], ok: (c: Cell) => boolean) => {
  const full = cells.filter((c) => c instanceof Date || text(c));
  return full.length ? full.filter(ok).length / full.length : 0;
};

/** guess looks at the values of a column whose heading says nothing. */
export function dictionary<F extends string>(words: Record<F, string[]>, extra: Record<string, F> = {}, guess: (cells: Cell[]) => F | null = () => null) {
  const known = new Map<string, F>();
  for (const f of Object.keys(words) as F[]) for (const w of words[f]) known.set(headingKey(w), f);
  for (const [w, f] of Object.entries(extra)) known.set(w, f as F);
  const knows = (heading: string) => known.has(headingKey(heading));

  /** The headings are the row in which we know the most words; many files have a title or empty rows above it. */
  function findTable(sheet: Cell[][]): Table | null {
    let best = -1, score = 0;
    sheet.slice(0, 25).forEach((row, i) => {
      const names = row.filter((c) => typeof c === "string" && /\p{L}/u.test(c));
      const s = names.filter((c) => knows(c as string)).length * 3 + names.length;
      if (names.length >= 2 && s > score) { best = i; score = s; }
    });
    if (best < 0) return null;
    const width = sheet.slice(best).reduce((most, r) => Math.max(most, r.length), 0);
    const keep = Array.from({ length: width }, (_, i) => i).filter((i) => text(sheet[best][i]) || sheet.slice(best + 1).some((r) => text(r[i]) || r[i] instanceof Date));
    const headers = keep.map((i) => text(sheet[best][i]).replace(/\s+/g, " "));
    const rows = sheet.slice(best + 1).map((r) => keep.map((i) => r[i] ?? null)).filter((r) => r.some((c) => c instanceof Date || text(c)));
    return { headers, rows };
  }

  function matchColumns({ headers, rows }: Table, remembered: Record<string, string> = {}): Match<F>[] {
    const out: Match<F>[] = headers.map(() => ({ field: null, how: null }));
    const taken = new Set<F>();
    const give = (i: number, field: F, how: How) => { if (!out[i].how && !taken.has(field)) { out[i] = { field, how }; taken.add(field); } };
    const keys = headers.map(headingKey);

    keys.forEach((k, i) => {
      const r = k && remembered[k];
      if (r === "skip") out[i] = { field: null, how: "remembered" };
      else if (r && r in words) give(i, r as F, "remembered");
    });
    // Longer headings first: "loading date" beats "date" when a file has both.
    keys.map((k, i) => [k, i] as const).sort((a, b) => b[0].length - a[0].length).forEach(([k, i]) => { const f = known.get(k); if (f) give(i, f, "sure"); });
    keys.forEach((k, i) => {
      if (out[i].how || !k) return;
      const hit = [...known].filter(([w]) => w.length > 3 && ` ${k} `.includes(` ${w} `)).sort((a, b) => b[0].length - a[0].length)[0];
      if (hit) give(i, hit[1], "maybe");
    });
    headers.forEach((_, i) => {
      if (out[i].how) return;
      const f = guess(rows.slice(0, 50).map((r) => r[i]));
      if (f) give(i, f, "maybe");
    });
    return out;
  }
  return { knows, findTable, matchColumns };
}
export type Dictionary = Pick<ReturnType<typeof dictionary>, "knows" | "findTable">;

export const LOADS = dictionary<FieldKey>(WORDS, { kg: "kg", t: "kg" }, (cells) =>
  share(cells, (c) => typeof c === "string" && cleanCode(c) !== null) >= 0.7 ? "wasteCode" : share(cells, (c) => typeof c !== "number" && cleanDate(c) !== null) >= 0.7 ? "date" : null);
export const { findTable, matchColumns } = LOADS;
/** The headings of a table in one line. The same line means the same kind of file. */
export const signature = (headers: string[]) => headers.map(headingKey).join("|");
