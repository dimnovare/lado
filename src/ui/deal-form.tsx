"use client";

import { useState, useTransition } from "react";
import { keepDeal, planDeal, sayDeal } from "@/app/day-actions";
import { FULL, leftPerTonne, NEEDS_YES } from "@/core/board";
import { cleanPrice, sayPrice } from "@/core/money";
import type { DealKey } from "@/db/deals";
import { LANGS, type Lang } from "@/text";
import { Again, useDraft } from "./draft";
import { Icon } from "./icons";
import { SaysSaved, useSelfSave } from "./self-save";

const CELLS: [DealKey, string][] = [["seller", "cell-6"], ["buyer", "cell-6"], ["fromPlace", "cell-3"], ["fromCountry", "cell-3"], ["toPlace", "cell-3"], ["toCountry", "cell-3"], ["material", "cell-6"], ["wasteCode", "cell-3"], ["ref", "cell-3"], ["buy", "cell-3"], ["sell", "cell-3"], ["haul", "cell-3"], ["kg", "cell-3"], ["until", "cell-6"]];
export type DealTyped = Record<DealKey, string>;
/** A deal on one sheet. What is left for us is reckoned while the prices are typed. A new deal has one button. A deal in the list saves itself, except where a change undoes the yes to it: that asks. */
export function DealForm({ id, first, known, countries, lang, note, can }: { id: number; first: DealTyped; known: Partial<Record<DealKey, string[]>>; countries: [string, string][]; lang: Lang; note?: boolean; can: boolean }) {
  const x = LANGS[lang].deals, own = useSelfSave(first, (some) => keepDeal(id, some), { asks: note ? NEEDS_YES : [], off: !id }), { v, set: put } = own, [no, setNo] = useState<string[]>([]), [busy, start] = useTransition(), bad = id ? own.bad : no;
  const draft = useDraft(v, first, put, { on: !id });
  const price = (k: "buy" | "sell" | "haul") => (v[k].trim() ? cleanPrice(v[k]) : null), left = leftPerTonne({ buy: price("buy"), sell: price("sell"), haul: price("haul") });
  const set = (k: DealKey, to: string, now = false) => put({ [k]: to } as Partial<DealTyped>, now && id > 0);
  const field = (k: DealKey) => {
    const same = { id: `d-${k}`, value: v[k], disabled: !can, "aria-invalid": bad.includes(k) || undefined };
    if (k === "fromCountry" || k === "toCountry") return <select {...same} onChange={(e) => set(k, e.target.value, true)}><option value="" />{countries.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select>;
    return <input {...same} type={k === "until" ? "date" : "text"} inputMode={["kg", "buy", "sell", "haul", "wasteCode"].includes(k) ? "decimal" : undefined} list={known[k] ? `dl-${k}` : undefined} onChange={(e) => set(k, e.target.value)} />;
  };
  return (
    <form {...(id ? own.form : { onSubmit: (e: React.FormEvent) => { e.preventDefault(); draft.drop(); start(async () => setNo(await keepDeal(0, v))); } })}>
      <Again found={draft.found} clear={draft.clear} lang={lang} />
      <div className="note">
        {CELLS.map(([k, size]) => <div key={k} className={`cell ${size} ${size === "cell-6" ? "cell-wide" : "cell-half"} ${bad.includes(k) ? "is-bad" : ""}`}><label htmlFor={`d-${k}`}>{x.f[k]}</label>{field(k)}{bad.includes(k) && <p className="cell-says" role="alert">{k === "ref" && v.ref.trim() ? x.twin : v[k].trim() ? x.bad : x.empty}</p>}</div>)}
        <div className="cell cell-6 cell-wide"><label htmlFor="d-left">{x.left}</label><output id="d-left" htmlFor="d-buy d-sell d-haul" className={left !== null && left < 0 ? "text-bad-ink" : ""}>{left === null ? "" : sayPrice(left, lang)}</output></div>
      </div>
      {Object.entries(known).map(([k, list]) => <datalist key={k} id={`dl-${k}`}>{list.map((n) => <option key={n} value={n} />)}</datalist>)}
      <p className="soft mt-3 max-w-[75ch]">{left !== null && left < 0 ? <b className="text-bad-ink">{x.loss}</b> : x.leftWhy(String(FULL / 1000))}</p>
      {can && (!id ? <p className="mt-4"><button className="btn" disabled={busy}>{x.make}</button></p>
        : own.waits ? <div className="save"><button type="button" className="btn btn-small" disabled={own.busy} onClick={own.sendAll}>{LANGS[lang].rare.yesAgain}</button><button type="button" className="link link-tall" onClick={own.undo}>{LANGS[lang].load.undo}</button><span className="soft min-w-0 flex-1 basis-[280px]">{x.change}</span></div>
          : <SaysSaved says={own.says} keep={own.keep} lang={lang} />)}
    </form>
  );
}
/** Yes or no to a deal that waits. */
export function DealYes({ id, lang, agree }: { id: number; lang: Lang; agree: boolean }) {
  const x = LANGS[lang].deals, [busy, start] = useTransition(), go = (s: "yes" | "no") => start(() => sayDeal(id, s));
  return agree ? <div className="flex flex-wrap gap-3"><button type="button" className="btn" disabled={busy} onClick={() => go("yes")}><Icon name="tick" />{x.yes}</button><button type="button" className="btn btn-quiet" disabled={busy} onClick={() => go("no")}>{x.no}</button></div> : <p>{x.waitText}</p>;
}
const after = (d: string, n = 1) => new Date(Date.parse(d) + n * 86_400_000).toISOString().slice(0, 10);
export function PlanLoads({ id, tomorrow, lang }: { id: number; tomorrow: string; lang: Lang }) {
  const x = LANGS[lang].deals, [days, setDays] = useState([tomorrow]), [busy, start] = useTransition();
  return (
    <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); start(async () => { await planDeal(id, days.filter(Boolean)); setDays([after(days.at(-1) || tomorrow)]); }); }}>
      {days.map((d, n) => <span key={n} className="flex items-end gap-2"><span className="flex-1"><label htmlFor={`pd-${n}`}>{x.day}</label><input id={`pd-${n}`} type="date" required value={d} onChange={(e) => setDays(days.map((o, i) => (i === n ? e.target.value : o)))} className="field" /></span>{days.length > 1 && <button type="button" className="btn btn-quiet btn-small min-h-[48px]" aria-label={`${LANGS[lang].books.remove}: ${d}`} onClick={() => setDays(days.filter((_, i) => i !== n))}><Icon name="close" size={18} /></button>}</span>)}
      <span className="flex flex-wrap items-center gap-x-5 gap-y-2"><button className="btn btn-small" disabled={busy}>{x.plan(days.length)}</button>{days.length < 20 && <button type="button" className="link link-tall" onClick={() => setDays([...days, after(days.at(-1) || tomorrow)])}>{x.more}</button>}</span>
    </form>
  );
}
