import { describe, expect, test } from "vitest";
import { CARD_KEYS } from "@/core/cards";
import { FIELD_KEYS } from "@/core/fields";
import { matchColumns } from "@/core/match";
import { COUNTRIES, countryOf } from "@/core/places";
import { countryName, type Lang, LANG_NAMES, LANGS } from "@/text";

type Leaf = [path: string, value: unknown];
const leaves = (o: unknown, path = ""): Leaf[] => (o && typeof o === "object" ? Object.entries(o).flatMap(([k, v]) => leaves(v, path ? `${path}.${k}` : k)) : [[path, o]]);
const all = Object.fromEntries(Object.entries(LANGS).map(([l, t]) => [l, new Map(leaves(t))])) as Record<Lang, Map<string, unknown>>;
// Names, signs and codes that are the same everywhere.
const SAME = /^(title|site\.title)$|\.cmr$|titleCmr|kinds\.program|^kg$|weights\.unit|tabs\.(back)|fields?Notes|sheetsIn|^(form\.number|books\.code|door\.emailHint|welcome\.practiceName)$|codes\.\d+\.0|\.f\.(ref|iban)$|recoveries|mail\.close/;

describe("every language", () => {
  test("is offered", () => expect(LANG_NAMES.map(([l]) => l).sort()).toEqual(Object.keys(LANGS).sort()));
  for (const lang of Object.keys(LANGS).filter((l) => l !== "en") as Lang[]) {
    test(`${lang} has every text and nothing is left in English`, () => {
      expect([...all[lang].keys()].sort()).toEqual([...all.en.keys()].sort());
      const left = [...all[lang]].filter(([k, v]) => typeof v === "string" && /[a-z]{3}/i.test(v) && v === all.en.get(k) && !SAME.test(k)).map(([k, v]) => `${k}: ${v}`);
      expect(left).toEqual([]);
    });
    test(`${lang} says something for every number`, () => {
      const odd: string[] = [];
      for (const [k, v] of all[lang]) if (typeof v === "function") {
        const en = all.en.get(k) as (...a: unknown[]) => unknown;
        if (v.length > en.length) odd.push(`${k} asks for more`);
        for (const n of [0, 1, 2, 5, 21]) { let said: unknown; try { said = v(n, n, n, n, n); } catch { continue; } if (/undefined|NaN|\[object/.test(JSON.stringify(said) ?? "undefined") && !/undefined|NaN|\[object/.test(JSON.stringify(en(n, n, n, n, n)) ?? "undefined")) odd.push(`${k}(${n}): ${JSON.stringify(said)}`); }
      }
      expect(odd).toEqual([]);
    });
  }
  test("knows its own headings, so that a table from LADO can be given back", () => {
    for (const [l, t] of Object.entries(LANGS)) { const got = matchColumns({ headers: FIELD_KEYS.map((f) => t.field[f]), rows: [] }); expect([l, ...got.map((m) => m.field)]).toEqual([l, ...FIELD_KEYS]); }
  });
  test("knows its own countries", () => { for (const l of Object.keys(LANGS) as Lang[]) expect(COUNTRIES.filter((c) => countryOf(countryName(c, l)) !== c).map((c) => `${l} ${countryName(c, l)}`)).toEqual([]); });
  test("Estonian quotation marks open below and close above", () => { for (const [k, v] of all.et) { const s = typeof v === "function" ? String(v) : String(v); expect([k, (s.match(/„/g) ?? []).length], k).toEqual([k, (s.match(/“/g) ?? []).length]); expect(s, k).not.toContain("”"); } });
  test("asks for the same things on a card", () => { for (const t of Object.values(LANGS)) for (const k of CARD_KEYS) expect(t.card[k]).toBeTruthy(); });
});
