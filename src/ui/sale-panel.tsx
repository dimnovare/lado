"use client";

import { useState, useTransition } from "react";
import { priceLoads, writeInvoice } from "@/app/money-actions";
import { sayAmount, sayMoney, times } from "@/core/money";
import { LANGS, type Lang } from "@/text";
import { Icon } from "./icons";

export const Print = ({ label }: { label: string }) => <button type="button" className="btn" onClick={() => window.print()}><Icon name="print" />{label}</button>;

export type ToBill = { id: number; name: string; kg: number; sell: number };
/** The loads of one buyer that are not on an invoice yet. All of them are taken; a person takes out what should wait. */
export function BuyerLoads({ buyer, loads, lang }: { buyer: string; loads: ToBill[]; lang: Lang }) {
  const x = LANGS[lang].sales, m = LANGS[lang].money, [off, setOff] = useState<number[]>([]), [busy, start] = useTransition(), [no, setNo] = useState(false);
  const on = loads.filter((l) => !off.includes(l.id)), net = on.reduce((n, l) => n + times(l.kg, l.sell), 0);
  return (
    <details className="copy"><summary><b className="min-w-0 flex-1 basis-[220px] break-words">{buyer}</b><span className="soft">{x.loads(on.length)}, {sayAmount(on.reduce((n, l) => n + l.kg, 0), lang)} t</span><span className="money">{sayMoney(net, lang)}</span><Icon name="down" size={20} className="turn text-act" /></summary>
      <div className="copy-in">
        <ul className="grid gap-2">{loads.map((l) => <li key={l.id}><label className="choice choice-row"><input type="checkbox" checked={!off.includes(l.id)} onChange={() => setOff(off.includes(l.id) ? off.filter((i) => i !== l.id) : [...off, l.id])} aria-label={`${x.take}: ${l.name}`} /><span>{l.name}</span><span className="money">{sayMoney(times(l.kg, l.sell), lang)}</span></label></li>)}</ul>
        <p className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2"><button type="button" className="btn btn-small" disabled={busy || !on.length} onClick={() => { setNo(false); start(async () => { if ((await writeInvoice(on.map((l) => l.id))) === "no") setNo(true); }); }}>{x.write}</button><span className="soft">{m.net}: {sayMoney(net, lang)}</span></p>
        <p role="alert" className={no ? "says says-bad mt-3" : ""}>{no && LANGS[lang].bill.closed}</p>
      </div>
    </details>
  );
}

export type Priceless = { id: number; name: string };
/** One price for all loads of a buyer that have none, or for the ones left ticked. */
export function PriceLoads({ buyer, loads, lang }: { buyer: string; loads: Priceless[]; lang: Lang }) {
  const x = LANGS[lang].sales, [v, setV] = useState(""), [off, setOff] = useState<number[]>([]), [bad, setBad] = useState(false), [busy, start] = useTransition(), id = `p-${loads[0].id}`;
  return (
    <details className="copy"><summary><b className="min-w-0 flex-1 basis-[220px] break-words">{buyer}</b><span className="soft">{x.loads(loads.length - off.length)}</span><Icon name="down" size={20} className="turn text-act" /></summary>
      <div className="copy-in">
        <ul className="grid gap-2">{loads.map((l) => <li key={l.id}><label className="choice choice-row"><input type="checkbox" checked={!off.includes(l.id)} onChange={() => setOff(off.includes(l.id) ? off.filter((i) => i !== l.id) : [...off, l.id])} /><span>{l.name}</span></label></li>)}</ul>
        <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); start(async () => setBad((await priceLoads(loads.filter((l) => !off.includes(l.id)).map((l) => l.id), { sell: v })).length > 0)); }}>
          <span><label htmlFor={id} className="block">{x.price}</label><input id={id} inputMode="decimal" required value={v} aria-invalid={bad || undefined} onChange={(e) => setV(e.target.value)} className={`field mt-1 w-[180px]! ${bad ? "is-bad" : ""}`} /></span>
          <button className="btn btn-small min-h-[48px]" disabled={busy || off.length === loads.length}>{x.priceSave}</button>
          <span role="alert" className="basis-full text-bad-ink">{bad && LANGS[lang].form.bad}</span>
        </form>
      </div>
    </details>
  );
}
