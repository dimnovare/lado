"use client";

import { useState, useTransition } from "react";
import { driverLink, stopLink, notGoing, sayArrived, sayLoaded, sayTruck } from "@/app/day-actions";
import type { Place } from "@/core/board";
import { LANGS, type Lang } from "@/text";
import { More } from "./more";
import { Trash } from "./trash";

/** The truck of a planned load. The carrier who drove this way last stands there already. */
export function TruckForm({ id, truck, carrier, lang }: { id: number; truck: string; carrier: string; lang: Lang }) {
  const t = LANGS[lang].trucks, [v, setV] = useState({ truck, carrier }), [bad, setBad] = useState(false), [busy, start] = useTransition();
  return (
    <details className="mt-2"><summary className="link link-tall">{t.add}</summary>
      <form className="mt-1 grid gap-2" onSubmit={(e) => { e.preventDefault(); start(async () => setBad(!(await sayTruck(id, v)))); }}>
        <span><label htmlFor={`t-${id}`}>{t.truck}</label><input id={`t-${id}`} required value={v.truck} onChange={(e) => setV({ ...v, truck: e.target.value })} className={`field ${bad ? "is-bad" : ""}`} /></span>
        <span><label htmlFor={`c-${id}`}>{t.carrier}</label><input id={`c-${id}`} value={v.carrier} onChange={(e) => setV({ ...v, carrier: e.target.value })} className="field" /></span>
        <button className="btn btn-small" disabled={busy}>{t.save}</button><p role="alert" className="text-bad-ink">{bad && t.bad}</p>
      </form>
    </details>
  );
}
export function LoadedForm({ id, lang }: { id: number; lang: Lang }) {
  const t = LANGS[lang].trucks, [kg, setKg] = useState(""), [bad, setBad] = useState(false), [busy, start] = useTransition();
  return (
    <form className="mt-2 grid gap-2" onSubmit={(e) => { e.preventDefault(); start(async () => setBad(!(await sayLoaded(id, kg)))); }}>
      <label htmlFor={`k-${id}`}>{t.weight}</label><input id={`k-${id}`} required inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value)} className={`field ${bad ? "is-bad" : ""}`} />
      <button className="btn btn-small" disabled={busy}>{t.loaded}</button><p role="alert" className="text-bad-ink">{bad && t.bad}</p>
    </form>
  );
}
export const Arrived = ({ id, lang }: { id: number; lang: Lang }) => { const [busy, start] = useTransition(); return <button type="button" className="btn btn-small btn-quiet mt-3" disabled={busy} onClick={() => start(() => sayArrived(id))}>{LANGS[lang].trucks.arrived}</button>; };
/** Everything about a truck that is not the next step. The link for the driver is copied; where the browser does not allow that, it stands there to be copied by hand. */
export function TruckMenu({ id, name, place, email, border, lang, children }: { id: number; name: string; place: Place; email: string; border: boolean; lang: Lang; children: React.ReactNode }) {
  const t = LANGS[lang].trucks, p = LANGS[lang].papers, [link, setLink] = useState(""), [ok, setOk] = useState(false);
  const copy = async () => { const l = await driverLink(id); setLink(l); try { await navigator.clipboard.writeText(l); setOk(true); } catch { setOk(false); } };
  const ask = async () => { location.href = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(t.askName(name))}&body=${encodeURIComponent(t.askText(name, await driverLink(id)))}`; };
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-2 [&>a]:flex-1">{children}
        {place === "needs" ? <Trash lang={lang} name={name} label={t.drop} sure={t.dropSure} go={() => notGoing(id)} /> : <More lang={lang} of={name} items={[
          { icon: "link", text: t.link, note: t.linkShort, go: copy }, place === "paper" && { icon: "mail", text: t.ask, go: ask },
          place === "found" && border && { icon: "print", text: p.cmr, href: `/load/${id}/cmr` }, place === "found" && border && { icon: "print", text: p.annex, href: `/load/${id}/annex` },
          link && { icon: "close", text: t.stopLink, go: async () => { await stopLink(id); setLink(""); setOk(false); } },
        ]} />}
      </div>
      <div role="status">{link && <p className="small mt-1 mb-2">{ok && <b className="text-ok-ink">{t.copied}. </b>}{t.linkNote}<input readOnly value={link} aria-label={t.link} onFocus={(e) => e.target.select()} className="field mt-1 text-[16px]!" /></p>}</div>
    </>
  );
}
