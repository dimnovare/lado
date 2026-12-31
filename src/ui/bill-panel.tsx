"use client";

import { useState, useTransition } from "react";
import { bringBack } from "@/app/actions";
import { acceptFinding, dropInvoice, sayInvoice, yesToAll, type Said } from "@/app/money-actions";
import type { InvoiceStep } from "@/core/invoice";
import { LANGS, type Lang } from "@/text";
import { Icon } from "./icons";
import { ToBin } from "./trash";

export function YesAll({ ids, label }: { ids: number[]; label: string }) {
  const [busy, start] = useTransition();
  return <button type="button" className="btn btn-small" disabled={busy} onClick={() => start(() => yesToAll(ids))}><Icon name="tick" size={20} />{label}</button>;
}

export type Asked = { tag: string; words: string; canAccept: boolean };
/** What should happen with an invoice. Yes is open only when every yellow question has an answer. */
export function BillPanel({ id, lang, step, asks, looks, mail, noteText, canDrop, open, name }: { id: number; name: string; lang: Lang; step: InvoiceStep; asks: Asked[]; looks: string[]; mail: string; noteText: string | null; canDrop: boolean; open: string }) {
  const t = LANGS[lang], b = t.bill, [busy, start] = useTransition(), [no, setNo] = useState(false), [why, setWhy] = useState(""), [says, setSays] = useState<Said>(null);
  const say = (s: InvoiceStep, text = "") => start(async () => { setSays(await sayInvoice(id, s, text)); setNo(false); });
  const words = says === "open" ? b.first : says === "closed" ? b.closed : says === "paid" ? b.paid : says === "ordered" ? b.ordered : "";
  const rare = <>{asks.length > 0 && mail && <a href={mail} className="dots" aria-label={b.write} data-hint={b.write}><Icon name="mail" size={22} /></a>}{step !== "wait" && <button type="button" className="btn btn-quiet btn-small" disabled={busy} onClick={() => say("wait")}><Icon name="repeat" size={20} />{b.again}</button>}{canDrop && <ToBin lang={lang} name={name} go={dropInvoice.bind(null, id)} back={bringBack} />}</>;
  return (
    <div className={busy ? "opacity-70" : ""}>
      {asks.length > 0 && <ul className="asks">{asks.map((a) => (
        <li key={a.tag}><span>{a.words}</span>{a.canAccept ? <button type="button" className="btn btn-small" disabled={busy} onClick={() => start(() => acceptFinding(id, a.tag))}>{b.right}</button> : <a href={open} className="btn btn-small">{b.edit}</a>}</li>
      ))}</ul>}
      {looks.length > 0 && <ul className="soft mt-4 grid gap-1 pl-5 [list-style:disc]">{looks.map((w) => <li key={w}>{w}</li>)}</ul>}
      {noteText && <p className="says says-bad mt-4">{noteText}</p>}
      {no ? (
        <form className="mt-5" onSubmit={(e) => { e.preventDefault(); say("no", why); }}>
          <label htmlFor="why" className="block font-semibold">{b.why}</label>
          <textarea id="why" autoFocus rows={3} maxLength={500} value={why} onChange={(e) => setWhy(e.target.value)} className="field mt-2" />
          <div className="mt-3 flex flex-wrap gap-3"><button className="btn btn-small" disabled={busy}>{b.no}</button><button type="button" className="link link-tall" onClick={() => setNo(false)}>{b.keep}</button></div>
        </form>
      ) : step === "wait" ? (
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <button type="button" className="btn" disabled={busy || asks.length > 0} onClick={() => say("yes")}><Icon name="tick" />{b.yes}</button>
          <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => setNo(true)}>{b.no}</button>
          {rare}
          {asks.length > 0 && <p className="soft basis-full">{b.first}</p>}
        </div>
      ) : <div className="mt-4 flex flex-wrap items-center gap-3">{rare}</div>}
      <p role="alert" className={words ? "says says-bad mt-4" : ""}>{words}</p>
    </div>
  );
}
