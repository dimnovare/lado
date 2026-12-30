"use client";

import { saveWay } from "@/app/actions";
import { FIELD_KEYS, isWeight, type FieldKey } from "@/core/fields";
import { LANGS, type Lang } from "@/text";
import { SameCells, sameFields } from "./same-cells";
import { SaysSaved, useSelfSave } from "./self-save";

type Now = { name: string; same: Partial<Record<string, string>>; unit: string; newer: boolean; columns: Record<string, string> };

/** One flat list of places, so each of them can save itself: s: what is the same in every row, c: what a column means. */
const flat = (n: Now): Record<string, string> => ({ name: n.name, unit: n.unit, newer: n.newer ? "yes" : "", ...Object.fromEntries(Object.entries(n.same).map(([k, v]) => [`s:${k}`, v ?? ""])), ...Object.fromEntries(Object.entries(n.columns).map(([k, v]) => [`c:${k}`, v])) });
const part = (v: Record<string, string>, begin: string) => Object.fromEntries(Object.entries(v).flatMap(([k, x]) => (k.startsWith(begin) ? [[k.slice(begin.length), x]] : [])));
const deep = (v: Record<string, string>): Now => ({ name: v.name, unit: v.unit, newer: v.newer === "yes", same: part(v, "s:"), columns: part(v, "c:") });
const double = (columns: Record<string, string>, f: string) => f !== "skip" && Object.values(columns).filter((x) => x === f).length > 1;

export function WayForm({ id, lang, program, before, countries }: { id: number; lang: Lang; program: boolean; before: Now; countries: [string, string][] }) {
  const t = LANGS[lang], w = t.way;
  const own = useSelfSave(flat(before), async (some, all) => {
    const next = deep(all), twice = Object.keys(some).filter((k) => k.startsWith("c:") && double(next.columns, all[k]));
    return twice.length ? twice : (await saveWay(id, next)).map((f) => `s:${f}`);
  });
  const now = deep(own.v), used = Object.values(now.columns), left = sameFields(used), twice = (f: string) => double(now.columns, f), bad = own.bad.filter((k) => k.startsWith("s:")).map((k) => k.slice(2) as FieldKey);
  return (
    <form {...own.form}>
      <label htmlFor="way" className="mt-9 block font-semibold">{w.name}</label>
      <input id="way" value={now.name} maxLength={80} autoComplete="off" className="field mt-2 max-w-[520px]" onChange={(e) => own.set({ name: e.target.value })} />
      {!program && left.length > 0 && (
        <section className="mt-10">
          <h2>{w.same}</h2><p className="mt-1.5 mb-4">{w.sameLead}</p>
          <SameCells fields={left} values={now.same} bad={bad} countries={countries} lang={lang} onChange={(f, v) => own.set({ [`s:${f}`]: v })} />
        </section>
      )}
      <fieldset className="mt-10">
        <legend className="text-[25px] leading-[1.15] font-bold">{w.newer}</legend>
        <div className="choices">
          {([[true, w.take], [false, w.leave]] as const).map(([v, [name, says]]) => <label key={name} className="choice"><input type="radio" name="newer" checked={now.newer === v} onChange={() => own.set({ newer: v ? "yes" : "" }, true)} /><span><b>{name}</b><small>{says}</small></span></label>)}
        </div>
      </fieldset>
      {used.length > 0 && (
        <section className="mt-10">
          <h2>{w.columns}</h2><p className="mt-1.5 mb-4">{w.columnsLead}</p>
          <ul className="rows">
            {Object.entries(now.columns).map(([h, f]) => (
              <li key={h}><div className="row"><b id={`h-${h}`} className="min-w-0 flex-1 basis-[200px] break-words first-letter:uppercase">{h}</b>
                <select aria-labelledby={`h-${h}`} value={f} className={`field flex-1 basis-[240px] ${twice(f) ? "is-ask" : ""}`} onChange={(e) => own.set({ [`c:${h}`]: e.target.value }, true)}><option value="skip">{t.match.skip}</option>{FIELD_KEYS.map((k) => <option key={k} value={k}>{t.field[k]}</option>)}</select>
              </div></li>
            ))}
          </ul>
          {used.some(isWeight) && <label className="mt-4 block max-w-[420px]">{t.match.unit}<select value={now.unit} className="field mt-1.5" onChange={(e) => own.set({ unit: e.target.value }, true)}>{(["auto", "kg", "t"] as const).map((u) => <option key={u} value={u}>{t.match.units[u]}</option>)}</select></label>}
        </section>
      )}
      <SaysSaved says={own.says} keep={own.keep} lang={lang} wrong={own.bad.some((k) => k.startsWith("c:")) ? t.match.twice : t.match.sameBad} className="mt-6" />
    </form>
  );
}
