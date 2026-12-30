"use client";

import { useState } from "react";
import { cleanKg, showCode, showKg } from "@/core/clean";
import { FIELD_KEYS, type LoadValues } from "@/core/fields";
import { pakisYear, registersFor, type Register } from "@/core/registers";
import { LANGS, type Lang } from "@/text";

const COUNTRIES = ["EE", "LV", "LT", "FI", "PL", "DE"], CODES = ["150101", "150102", "191201", "170405"] as const, empty = Object.fromEntries(FIELD_KEYS.map((k) => [k, null])) as unknown as LoadValues;
/** The first thing on the front page: a transport note one can change, and the copies that follow from it by LADO's own rules. */
export function CopyDemo({ lang, names, day }: { lang: Lang; names: Record<string, string>; day: string }) {
  const t = LANGS[lang], x = t.site.demo, [v, setV] = useState({ from: "EE", to: "LV", code: "150101" as (typeof CODES)[number], kg: "22 040", day }), kg = cleanKg(v.kg);
  const load: LoadValues = { ...empty, date: v.day || null, fromCountry: v.from, toCountry: v.to, wasteCode: v.code, kg }, year = pakisYear(load), list: Register[] = [...registersFor(load), ...(year ? (["PAKIS"] as const) : [])];
  const weight = (r: Register) => (kg === null ? "" : r === "KOTKAS" || r === "DIWASS" ? `${String(kg / 1000).replace(".", lang === "ru" ? "," : ".")} ${lang === "ru" ? "т" : "t"}` : `${showKg(kg)} ${lang === "ru" ? "кг" : "kg"}`);
  const pick = (k: "from" | "to") => <select id={`x-${k}`} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })}>{COUNTRIES.map((c) => <option key={c} value={c}>{names[c]}</option>)}</select>;
  return (
    <div className="demo">
      <h2 className="mb-3 text-[18px]!">{x.title}</h2>
      <div className="note">
        <div className="cell cell-6"><label htmlFor="x-from">{x.from}</label>{pick("from")}</div><div className="cell cell-6"><label htmlFor="x-to">{x.to}</label>{pick("to")}</div>
        <div className="cell cell-12"><label htmlFor="x-code">{x.code}</label><select id="x-code" value={v.code} onChange={(e) => setV({ ...v, code: e.target.value as (typeof CODES)[number] })}>{CODES.map((c) => <option key={c} value={c}>{showCode(c)} {x.codes[c]}</option>)}</select></div>
        <div className="cell cell-6"><label htmlFor="x-day">{x.day}</label><input id="x-day" type="date" value={v.day} onChange={(e) => setV({ ...v, day: e.target.value })} /></div><div className="cell cell-6"><label htmlFor="x-kg">{x.kg}</label><input id="x-kg" inputMode="decimal" value={v.kg} onChange={(e) => setV({ ...v, kg: e.target.value })} /></div>
      </div>
      <ul className="demo-copies" aria-live="polite" aria-label={x.copies(list.length)}>
        {list.map((r, i) => <li key={r} style={{ marginInline: `${(i + 1) * 10}px` }}><b>{r}</b><span>{r === "PAKIS" ? x.year(year!) : t.send.what[r]}</span><span className="money">{weight(r)}</span></li>)}
        {!list.length && <li className="mx-[10px]"><span>{x.copies(0)}</span></li>}
      </ul>
      <p className="soft small mt-4">{x.note}</p>
    </div>
  );
}
