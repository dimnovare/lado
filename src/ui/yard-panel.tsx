"use client";

import { useState, useTransition } from "react";
import { keepYard, sayCount, sayLimit, saySorted } from "@/app/day-actions";
import { sayAmount } from "@/core/money";
import { LANGS, type Lang } from "@/text";
import { Icon } from "./icons";
import { SaysSaved, useSelfSave } from "./self-save";

export function NewYard({ places, lang }: { places: string[]; lang: Lang }) {
  const x = LANGS[lang].stock, [v, setV] = useState({ name: "", place: "" }), [busy, start] = useTransition();
  return (
    <form className="mt-5 max-w-[640px]" onSubmit={(e) => { e.preventDefault(); start(async () => { if (await keepYard(0, v)) setV({ name: "", place: "" }); }); }}>
      <div className="note"><div className="cell cell-6 cell-wide"><label htmlFor="y-place">{x.place}</label><input id="y-place" required list="y-places" value={v.place} onChange={(e) => setV({ ...v, place: e.target.value })} /></div><div className="cell cell-6 cell-wide"><label htmlFor="y-name">{x.name}</label><input id="y-name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></div></div>
      <datalist id="y-places">{places.map((p) => <option key={p} value={p} />)}</datalist><button className="btn mt-4" disabled={busy}>{x.add}</button>
    </form>
  );
}
/** What the permit allows, and what somebody really counted. */
export function PileForm({ yard, code, name, limit, lang }: { yard: number; code: string; name: string; limit: string; lang: Lang }) {
  const x = LANGS[lang].stock, own = useSelfSave({ limit }, async (some) => ((await sayLimit(yard, code, some.limit ?? "")) ? [] : ["limit"])), [n, setN] = useState(""), [says, setSays] = useState<[text: string, bad?: boolean] | null>(null), [busy, start] = useTransition();
  return (
    <details><summary className="link link-tall small" aria-label={`${x.count}: ${name}`}>{limit ? x.count : `${x.noLimit}, ${x.count.toLowerCase()}`}</summary>
      <div className="mt-2 grid gap-5 pb-2 md:grid-cols-2">
        <form className="grid content-start gap-2" onSubmit={(e) => { e.preventDefault(); start(async () => { const d = await sayCount(yard, code, n); setSays(d === null ? [x.bad, true] : [d ? x.counted(`${d > 0 ? "+" : ""}${sayAmount(d, lang)}`) : x.same]); if (d !== null) setN(""); }); }}>
          <label htmlFor={`n-${yard}-${code}`}>{x.countLead}</label><span className="flex gap-2"><input id={`n-${yard}-${code}`} required inputMode="decimal" value={n} onChange={(e) => setN(e.target.value)} className="field" /><button className="btn btn-small min-h-[48px]" disabled={busy}>{x.count}</button></span></form>
        <form className="grid content-start gap-2" {...own.form}>
          <label htmlFor={`l-${yard}-${code}`}>{x.setLimit}</label><input id={`l-${yard}-${code}`} inputMode="decimal" value={own.v.limit} aria-invalid={own.bad.length > 0 || undefined} onChange={(e) => own.set({ limit: e.target.value })} className={`field ${own.bad.length ? "is-bad" : ""}`} />{own.says && <SaysSaved says={own.says} keep={own.keep} lang={lang} wrong={x.bad} className="" />}</form>
        <p role="status" className={says ? `says md:col-span-2 ${says[1] ? "says-bad" : ""}` : ""}>{says?.[0]}</p>
      </div>
    </details>
  );
}
export function SortForm({ yard, codes, lang }: { yard: number; codes: { value: string; name: string }[]; lang: Lang }) {
  const x = LANGS[lang].stock, none = () => ({ code: "", tonnes: "" }), [from, setFrom] = useState(none()), [to, setTo] = useState([none()]), [says, setSays] = useState<"" | "ok" | "bad" | "more">(""), [busy, start] = useTransition();
  return (
    <details className="copy border-t!"><summary><b className="flex-1">{x.sort}</b><Icon name="down" size={20} className="turn text-act" /></summary>
      <form className="copy-in" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await saySorted(yard, from.code, from.tonnes, to); setSays(r ?? "ok"); if (!r) { setFrom(none()); setTo([none()]); } }); }}>
        <p className="mb-3">{x.sortLead}</p>
        <div className="note max-w-[640px]"><div className="cell cell-8"><label htmlFor={`sf-${yard}`}>{x.from}</label><select id={`sf-${yard}`} required value={from.code} onChange={(e) => setFrom({ ...from, code: e.target.value })}><option value="" />{codes.map((c) => <option key={c.value} value={c.value}>{c.name}</option>)}</select></div><div className="cell cell-4"><label htmlFor={`st-${yard}`}>{x.tonnes}</label><input id={`st-${yard}`} required inputMode="decimal" value={from.tonnes} onChange={(e) => setFrom({ ...from, tonnes: e.target.value })} /></div>
          {to.map((o, n) => <div key={n} className="contents"><div className="cell cell-8"><label htmlFor={`oc-${yard}-${n}`}>{x.to}: {x.code.toLowerCase()}</label><input id={`oc-${yard}-${n}`} list={`cl-${yard}`} inputMode="numeric" value={o.code} onChange={(e) => setTo(to.map((p, i) => (i === n ? { ...p, code: e.target.value } : p)))} /></div><div className="cell cell-4"><label htmlFor={`ot-${yard}-${n}`}>{x.tonnes}</label><input id={`ot-${yard}-${n}`} inputMode="decimal" value={o.tonnes} onChange={(e) => setTo(to.map((p, i) => (i === n ? { ...p, tonnes: e.target.value } : p)))} /></div></div>)}</div>
        <datalist id={`cl-${yard}`}>{codes.map((c) => <option key={c.value} value={c.value}>{c.name}</option>)}</datalist>
        <p className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2"><button type="button" className="link link-tall" onClick={() => setTo([...to, none()])}><Icon name="plus" size={18} className="mr-1" />{LANGS[lang].books.addRow}</button><button className="btn btn-small" disabled={busy}>{x.save}</button></p>
        <p role="status" className={says ? `says mt-2 ${says === "ok" ? "" : "says-bad"}` : ""}>{says && (says === "ok" ? LANGS[lang].deals.saved : x[says])}</p>
      </form>
    </details>
  );
}
