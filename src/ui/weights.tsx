"use client";

import { useState, useTransition } from "react";
import { leaveWeight } from "@/app/day-actions";
import { dropSlack, keepSlack } from "@/app/money-actions";
import { showKg } from "@/core/clean";
import { allowed, cleanPct, cleanSlackKg } from "@/core/slack";
import { LANGS, type Lang } from "@/text";
import { Icon } from "./icons";
import { SaysSaved, useSelfSave } from "./self-save";
import { gone, Trash } from "./trash";

type Typed = { kg: string; pct: string };
type Bad = string[];
const TRUCK = 22_000;

/** Kilograms and percent side by side, and what the two mean for a truck. */
function Two({ id, v, set, bad, lang }: { id: string; v: Typed; set: (v: Typed) => void; bad: Bad; lang: Lang }) {
  const x = LANGS[lang].weights, kg = cleanSlackKg(v.kg), pct = cleanPct(v.pct);
  return (
    <>
      <div className="flex flex-wrap gap-4">{(["kg", "pct"] as const).map((k) => <div key={k}><label htmlFor={`${id}-${k}`} className="block font-semibold">{x[k]}</label><input id={`${id}-${k}`} inputMode="decimal" autoComplete="off" value={v[k]} aria-invalid={bad.includes(k) || undefined} aria-describedby={`${id}-says`} onChange={(e) => set({ ...v, [k]: e.target.value })} className={`field mt-1 w-[150px]! ${bad.includes(k) ? "is-bad" : ""}`} /></div>)}</div>
      <p id={`${id}-says`} role="status" className={`mt-2 ${bad.length ? "font-semibold text-bad-ink" : "soft"}`}>{bad.length ? x.bad : kg !== null && pct !== null && v.kg + v.pct ? x.means(showKg(allowed({ kg, pct }, TRUCK))) : ""}</p>
    </>
  );
}

export function WeightRules({ usual, own, names, lang }: { usual: Typed; own: (Typed & { name: string })[]; names: string[]; lang: Lang }) {
  const x = LANGS[lang].weights, none = { kg: "", pct: "" }, { v, set, bad, says, keep, form } = useSelfSave<Typed>(usual, (_, all) => keepSlack(null, all));
  const [name, setName] = useState(""), [one, setOne] = useState<Typed>(none), [oneBad, setOneBad] = useState<Bad>([]), [busy, start] = useTransition();
  return (
    <>
      <form className="mt-5" {...form}>
        <Two id="w" v={v} set={set} bad={bad} lang={lang} />
        <SaysSaved says={says} keep={keep} lang={lang} />
      </form>
      <h3 className="mt-9 text-[21px]">{x.own}</h3><p className="soft mt-1 max-w-[62ch]">{x.ownLead}</p>
      {own.length > 0 && <ul className="rows mt-4">{own.map((o) => <li key={o.name}><div className="row"><span className="min-w-0 flex-1 basis-[240px]"><b className="font-semibold">{o.name}</b><span className="soft small block">{x.both(o.kg, o.pct)}</span></span><Trash lang={lang} name={o.name} go={async () => { await dropSlack(o.name); gone(LANGS[lang].trash.removed(o.name), () => keepSlack(o.name, { kg: o.kg, pct: o.pct })); }} /></div></li>)}</ul>}
      <form className="mt-5" onSubmit={(e) => { e.preventDefault(); start(async () => { const b = await keepSlack(name, one); setOneBad(b); if (!b.length) { setName(""); setOne(none); } }); }}>
        <label htmlFor="w-name" className="block font-semibold">{x.company}</label>
        <input id="w-name" required list="w-names" autoComplete="off" value={name} aria-invalid={oneBad.includes("name") || undefined} onChange={(e) => setName(e.target.value)} className="field mt-1 mb-4 max-w-[420px]" /><datalist id="w-names">{names.map((n) => <option key={n} value={n} />)}</datalist>
        <Two id="o" v={one} set={setOne} bad={oneBad} lang={lang} />
        <button className="btn btn-quiet mt-4" disabled={busy}>{x.add}</button>
      </form>
    </>
  );
}

/** What can be done about a load that weighed something else at the receiver. */
export function OffButtons({ id, of, mail, lang }: { id: number; of: string; mail: string; lang: Lang }) {
  const x = LANGS[lang].weights, [busy, start] = useTransition();
  return <span className="flex items-center gap-3"><button type="button" className="btn btn-quiet btn-small" disabled={busy} onClick={() => start(() => leaveWeight(id))}><Icon name="tick" size={18} />{x.leave}</button><a href={mail} className="dots" aria-label={`${x.write}: ${of}`} data-hint={x.write}><Icon name="mail" size={22} /></a></span>;
}
