"use client";

import { useState, useTransition } from "react";
import { settle } from "@/app/actions";
import { isWeight, KIND, type FieldKey } from "@/core/fields";
import { PAPER_KINDS, type PaperKind } from "@/core/paper";
import { LANGS, type Lang } from "@/text";

/** differs: paper and table say different things. add: the table has nothing there. see: nobody has read the paper, a person looks and types. */
export type Row = { field: FieldKey; how: "differs" | "add" | "see"; paper: string; quote: string; sure: boolean; table: string };

export function PaperForm({ id, to, kind, rows, same, lang, countries, next }: { id: number; to: number | "new"; kind: PaperKind; rows: Row[]; same: FieldKey[]; lang: Lang; countries: [string, string][]; next: "check" | "load" }) {
  const all = LANGS[lang], t = all.paper;
  const [typed, setTyped] = useState<Partial<Record<FieldKey, string>>>(() => Object.fromEntries(rows.filter((r) => r.how !== "differs").map((r) => [r.field, r.how === "add" ? r.paper : r.table])));
  const [pick, setPick] = useState<Partial<Record<FieldKey, "paper" | "table">>>({}), [what, setWhat] = useState(kind), [bad, setBad] = useState<FieldKey[]>([]), [ask, setAsk] = useState(false), [busy, start] = useTransition();
  const differs = rows.filter((r) => r.how === "differs"), cells = rows.filter((r) => r.how !== "differs"), adds = rows.some((r) => r.how === "add");
  const unit = (f: FieldKey, v: string) => (isWeight(f) && v ? `${v} ${all.kg}` : v);
  return (
    <form onSubmit={(e) => {
      e.preventDefault();
      if (differs.some((r) => !pick[r.field])) return setAsk(true);
      const said = { ...Object.fromEntries(cells.filter((r) => r.how === "add" || to === "new" || (typed[r.field] ?? "") !== r.table).map((r) => [r.field, typed[r.field] ?? ""])), ...Object.fromEntries(differs.filter((r) => pick[r.field] === "paper").map((r) => [r.field, r.paper])) };
      start(async () => { setBad((await settle(id, to, said, what, next)) ?? []); });
    }}>
      {differs.map((r) => (
        <fieldset key={r.field} className="ask mb-4 px-5! py-5!">
          <legend className="float-left mb-3 w-full text-[21px] font-bold">{all.field[r.field].replace(/,.*/, "")}: {t.whichOne}</legend>
          <div className="clear-both grid gap-2.5 sm:grid-cols-2">
            {(["paper", "table"] as const).map((side) => (
              <label key={side} className="choice"><input type="radio" name={`d-${r.field}`} checked={pick[r.field] === side} onChange={() => { setPick({ ...pick, [r.field]: side }); setAsk(false); }} />
                <span><small>{side === "paper" ? t.onPaper : t.inTable}</small><b className="text-[21px] text-ink">{unit(r.field, r[side])}</b>{side === "paper" && r.quote && <small>{t.quote(r.quote)}</small>}</span></label>
            ))}
          </div>
        </fieldset>
      ))}
      {cells.length > 0 && (
        <>
          <p className="mb-2.5">{to === "new" ? t.freshLead : adds ? t.add : t.look}</p>
          <div className="note note-flow mb-4">
            {cells.map((r) => {
              const wrong = bad.includes(r.field), says = wrong ? all.ask.badHint[KIND[r.field]] || all.ask.bad : r.how === "add" && !r.sure ? t.unsure : r.how === "add" && r.quote && r.quote !== typed[r.field] ? t.quote(r.quote) : "";
              const set = { id: `p-${r.field}`, value: typed[r.field] ?? "", "aria-invalid": wrong, "aria-describedby": says ? `p-${r.field}-n` : undefined };
              return (
                <div key={r.field} className={`cell cell-6 ${["sender", "receiver", "carrier", "material"].includes(r.field) ? "cell-wide" : ""} ${wrong ? "is-bad" : r.how === "add" && !r.sure ? "is-ask" : ""}`}>
                  <label htmlFor={set.id}>{all.field[r.field]}</label>
                  {KIND[r.field] === "country"
                    ? <select {...set} onChange={(e) => setTyped({ ...typed, [r.field]: e.target.value })}><option value="" />{countries.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
                    : <input {...set} autoComplete="off" inputMode={isWeight(r.field) ? "decimal" : undefined} onChange={(e) => { setTyped({ ...typed, [r.field]: e.target.value }); setBad(bad.filter((f) => f !== r.field)); }} />}
                  {says && <p id={`p-${r.field}-n`} className={`cell-says ${wrong ? "" : r.sure ? "text-soft!" : "text-ask-ink!"}`}>{says}</p>}
                </div>
              );
            })}
          </div>
        </>
      )}
      {same.length > 0 && <p className="soft mb-4">{t.sameAll(same.map((f) => all.field[f].replace(/,.*/, "").toLocaleLowerCase(lang)).join(", "))}</p>}
      <label className="block max-w-[420px]"><span className="font-semibold">{t.kind}</span><select className="field mt-1.5" value={what} onChange={(e) => setWhat(e.target.value as PaperKind)}>{PAPER_KINDS.map((k) => <option key={k} value={k}>{t.kinds[k]}</option>)}</select></label>
      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
        <button className="btn" disabled={busy}>{to === "new" ? t.okNew : t.ok}</button>
        <p role="alert" className="font-semibold text-bad-ink">{ask ? t.choose : bad.length ? all.load.notSaved : ""}</p>
      </div>
    </form>
  );
}
