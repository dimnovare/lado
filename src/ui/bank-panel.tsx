"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { makePayments, rowIs } from "@/app/money-actions";
import { sayMoney } from "@/core/money";
import { LANGS, type Lang } from "@/text";

export type ToPay = { id: number; party: string; about: string; left: number; good: boolean; late: boolean };
/** Pick what goes into the payment file. LADO only makes the file. */
export function PayPanel({ list, day: first, hasIban, lang }: { list: ToPay[]; day: string; hasIban: boolean; lang: Lang }) {
  const x = LANGS[lang].bank, m = LANGS[lang].money, [off, setOff] = useState<number[]>([]), [day, setDay] = useState(first), [says, setSays] = useState<"" | "made" | "noIban" | "none">(""), [busy, start] = useTransition();
  const on = list.filter((i) => i.good && !off.includes(i.id)), sum = on.reduce((n, i) => n + i.left, 0);
  const make = () => start(async () => {
    setSays(""); const r = await makePayments(on.map((i) => i.id), day);
    if (typeof r === "string") return setSays(r === "iban" ? "noIban" : "none");
    const a = document.createElement("a"), url = URL.createObjectURL(new Blob([r.file], { type: "application/xml" }));
    a.href = url; a.download = r.name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000); setSays("made");
  });
  return (
    <>
      {list.length ? <>
        <ul className="grid gap-2">{list.map((i) => (
          <li key={i.id}><label className="choice choice-row"><input type="checkbox" disabled={!i.good} checked={i.good && !off.includes(i.id)} onChange={() => setOff(off.includes(i.id) ? off.filter((o) => o !== i.id) : [...off, i.id])} />
            <span className="min-w-0"><b>{i.party}</b><small>{i.about}{i.late && <span className="font-semibold text-bad-ink"> {m.late}</span>}{!i.good && <span className="font-semibold text-bad-ink"> {x.badIban} <Link className="link" href={`/money/${i.id}`}>{LANGS[lang].bill.edit}</Link></span>}</small></span><span className="money">{sayMoney(i.left, lang)}</span></label></li>
        ))}</ul>
        {hasIban ? <div className="mt-5 flex flex-wrap items-end gap-3"><span><label htmlFor="payday" className="block">{x.pick}</label><input id="payday" type="date" min={first} value={day} onChange={(e) => setDay(e.target.value)} className="field mt-1 w-[180px]!" /></span><button type="button" className="btn" disabled={busy || !on.length || !day} onClick={make}>{x.make(on.length, sayMoney(sum, lang))}</button></div>
          : <p className="ask-note mt-5 flex flex-wrap items-center justify-between gap-3"><span>{x.noIban}</span><Link href="/money/own" className="btn btn-small">{m.tabs.own}</Link></p>}
      </> : says !== "made" && <p className="sheet px-5 py-5">{x.payNone}</p>}
      <p role="status" className={says ? `says mt-4 ${says === "made" ? "" : "says-bad"}` : ""}>{says && x[says]}</p>
    </>
  );
}

export type Choice = { value: string; name: string };
/** What was this payment for? One list: likely invoices first, then the others, then everything else a payment can be. Choosing is the answer. Somebody who walks through the list with the arrow keys answers with Enter or by leaving it. */
export function RowAsk({ id, left, maybe, open, accounts, lang }: { id: number; left: number; maybe: Choice[]; open: Choice[]; accounts: Choice[]; lang: Lang }) {
  const x = LANGS[lang].bank, [v, setV] = useState(""), [bad, setBad] = useState(false), [busy, start] = useTransition(), arrows = useRef(false);
  const save = (what: string) => start(async () => setBad(!(await rowIs(id, what.startsWith("i") ? { invoice: Number(what.slice(1)) } : { account: what.slice(1) }))));
  return (
    <div className="mt-3">
      {maybe.length > 0 && maybe.length < 4 && <p className="mb-3 flex flex-wrap gap-2">{maybe.map((o) => <button key={o.value} type="button" className="btn btn-small" disabled={busy} onClick={() => save(o.value)}>{o.name}</button>)}</p>}
      <select disabled={busy} className="field" aria-label={`${x.ask} ${sayMoney(left, lang)}`} value={v} onPointerDown={() => { arrows.current = false; }} onKeyDown={(e) => { if (e.key === "Enter" && v) { e.preventDefault(); save(v); } else if (e.key !== "Tab") arrows.current = true; }}
          onChange={(e) => { setV(e.target.value); if (!arrows.current && e.target.value) save(e.target.value); }} onBlur={() => { if (arrows.current && v) save(v); }}>
          <option value="">{x.account}</option>
          {open.length > 0 && <optgroup label={x.which}>{open.map((o) => <option key={o.value} value={o.value}>{o.name}</option>)}</optgroup>}
          <optgroup label={x.other}>{accounts.map((o) => <option key={o.value} value={o.value}>{o.name}</option>)}</optgroup>
        </select>
      <p role="alert" className="text-bad-ink">{bad && LANGS[lang].bill.closed}</p>
    </div>
  );
}

