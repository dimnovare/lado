"use client";

import { useState, useTransition } from "react";
import { putCompanies, putInTable, throwAway } from "@/app/actions";
import { cleanCard, isCardKey, LIST_KEYS } from "@/core/cards";
import { clean, unitIn } from "@/core/clean";
import { FIELD_KEYS, isField, isWeight, type FieldKey } from "@/core/fields";
import type { Match as M } from "@/core/match";
import { LANGS, type Lang } from "@/text";
import { SameCells, sameFields } from "./same-cells";
import { show } from "./show";

type Props = {
  id: number; lang: Lang; what: "loads" | "companies"; headers: string[]; samples: string[][]; rows: number;
  matches: M<string>[]; same: Partial<Record<string, string>>; unit: string; countries: [string, string][];
};

export function Match({ id, lang, what, headers, samples, rows, matches, same: before, unit: unitBefore, countries }: Props) {
  const t = LANGS[lang], firms = what === "companies";
  const [fields, setFields] = useState(matches.map((m) => m.field)), [touched, setTouched] = useState<number[]>([]);
  const [same, setSame] = useState(before), [unit, setUnit] = useState(unitBefore), [bad, setBad] = useState<FieldKey[]>([]), [busy, start] = useTransition();
  const options: [string, string][] = firms ? LIST_KEYS.map((k) => [k, k === "name" ? t.cardName : t.card[k]]) : FIELD_KEYS.map((k) => [k, isWeight(k) ? t.field[k].replace(/,.*/, "") : t.field[k]]);
  const twice = (f: string | null) => f !== null && fields.filter((x) => x === f).length > 1;
  const clash = fields.some(twice), nothing = firms ? !fields.includes("name") : !fields.some((f) => f === "date" || f === "kg");
  const unsure = (i: number) => matches[i].how === "maybe" && !touched.includes(i);
  const unitOf = (i: number) => unitIn(headers[i]) ?? (unit === "kg" || unit === "t" ? unit : null);
  const reads = (i: number, sample: string) => { const f = fields[i]; return isField(f) ? show(f, clean(f, sample, unitOf(i)), lang) + (isWeight(f) && clean(f, sample, unitOf(i)) ? ` ${t.kg}` : "") : isCardKey(f) ? (cleanCard(f, sample) ?? "") : sample; };
  // The doubtful ones first, then what is understood, then what will not be used.
  const rank = (i: number) => (matches[i].how === "maybe" ? 0 : matches[i].field ? 1 : 2);
  const order = headers.map((_, i) => i).sort((a, b) => rank(a) - rank(b) || a - b);
  const left = firms ? [] : sameFields(fields);

  return (
    <>
      <div className="sheet mt-7 overflow-hidden">
        <div className="hidden border-b border-line px-6 py-3 text-[16px] font-semibold text-soft md:grid md:grid-cols-2 md:gap-8"><span>{t.match.yours}</span><span>{t.match.ours}</span></div>
        {order.map((i, n) => {
          const f = fields[i], sample = samples[i][0], read = f && sample ? reads(i, sample) : "";
          const ask = unsure(i) || twice(f), loose = isWeight(f) && !unitIn(headers[i]);
          return (
            <div key={i}>
              {rank(i) === 2 && (n === 0 || rank(order[n - 1]) !== 2) && <h2 className="border-b border-line bg-desk px-4 py-3 text-[18px] md:px-6">{t.match.otherColumns}</h2>}
              <div className={`grid gap-x-8 gap-y-3 border-b border-line px-4 md:grid-cols-2 md:items-center md:px-6 ${ask ? "bg-ask/45 py-4" : "py-2.5"}`}>
                <div className="min-w-0">
                  <p className="font-semibold break-words" id={`c${i}`}>{headers[i] || t.match.emptyCells}{unsure(i) && <span className="tag tag-wait ml-3">{t.match.check}</span>}</p>
                  <p className={`text-[16px] text-soft ${ask ? "break-words" : "truncate"}`}>{samples[i].join(", ") || t.match.emptyCells}</p>
                </div>
                <div className="min-w-0">
                  <select aria-labelledby={`c${i}`} value={f ?? ""} className={`field ${ask ? "is-ask" : ""}`} onChange={(e) => { const v = e.target.value || null; setFields(fields.map((x, j) => (j === i ? v : x))); setTouched([...touched, i]); }}>
                    <option value="">{t.match.skip}</option>
                    {options.map(([k, name]) => <option key={k} value={k}>{name}</option>)}
                  </select>
                  {loose && (
                    <label className="mt-2 block text-[16px] text-soft">{t.match.unit}
                      <select value={unit} className="field mt-1" onChange={(e) => setUnit(e.target.value)}>{(["auto", "kg", "t"] as const).map((u) => <option key={u} value={u}>{t.match.units[u]}</option>)}</select>
                    </label>
                  )}
                  {f && sample && (ask || loose || !read || read !== sample) && <p className={`mt-1.5 text-[16px] ${read ? "text-soft" : "font-semibold text-bad-ink"}`}>{read ? t.match.reads(read) : t.match.unread}{matches[i].how === "remembered" && !touched.includes(i) && <span>. {t.match.remembered}.</span>}</p>}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {left.length > 0 && (
        <section className="mt-9">
          <h2>{t.match.sameTitle}</h2>
          <p className="mt-1.5 mb-4 max-w-[64ch]">{t.match.sameLead}</p>
          <SameCells fields={left} values={same} bad={bad} countries={countries} lang={lang} onChange={(f, v) => { setSame({ ...same, [f]: v }); setBad(bad.filter((x) => x !== f)); }} />
        </section>
      )}
      <p role="alert" className={clash || nothing ? "mt-5 rounded-md bg-ask px-5 py-4 text-ask-ink" : bad.length ? "says says-bad mt-5" : ""}>{clash ? t.match.twice : nothing ? (firms ? t.match.companiesNone : t.match.noColumns) : bad.length ? t.match.sameBad : ""}</p>
      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
        <button type="button" className="btn" disabled={busy || clash || nothing} onClick={() => start(async () => { if (firms) return putCompanies(id, fields); setBad(await putInTable(id, fields, { same: Object.fromEntries(left.map((f) => [f, same[f] ?? ""])), unit })); })}>{busy ? t.match.busy : firms ? t.match.companiesOk : t.match.ok}</button>
        <button type="button" className="link link-tall" disabled={busy} onClick={() => start(() => throwAway(id))}>{t.match.throwAway}</button>
      </div>
    </>
  );
}
