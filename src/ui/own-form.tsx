"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { keepLastNo, moneyRules, saveOurs } from "@/app/money-actions";
import type { PayBy } from "@/core/invoice";
import { LANGS, type Lang } from "@/text";
import { SaysSaved, useSelfSave } from "./self-save";

const FIELDS = [["code", "cell-6"], ["vatNo", "cell-6"], ["address", "cell-6"], ["town", "cell-3"], ["zip", "cell-3"], ["iban", "cell-6"], ["bank", "cell-6"], ["email", "cell-6"], ["phone", "cell-6"]] as const;
export type OurTyped = Record<(typeof FIELDS)[number][0], string>;
export function OwnForm({ own, lang }: { own: OurTyped; lang: Lang }) {
  const x = LANGS[lang].own, { v, set, bad, says, keep, form } = useSelfSave(own, saveOurs);
  return (
    <form {...form}>
      <div className="note">{FIELDS.map(([k, size]) => <div key={k} className={`cell ${size} ${size === "cell-6" ? "cell-wide" : ""} ${bad.includes(k) ? "is-bad" : ""}`}><label htmlFor={`o-${k}`}>{x.f[k]}</label><input id={`o-${k}`} value={v[k]} type={k === "email" ? "email" : "text"} aria-invalid={bad.includes(k) || undefined} onChange={(e) => set({ [k]: e.target.value })} />{bad.includes(k) && <p className="cell-says" role="alert">{x.badIban}</p>}</div>)}</div>
      <SaysSaved says={says} keep={keep} lang={lang} />
    </form>
  );
}
export function MoneyRules({ payBy, auto, lastNo, nextNo, lang }: { payBy: PayBy; auto: string; lastNo: string; nextNo: string; lang: Lang }) {
  const x = LANGS[lang].own, [by, setBy] = useState(payBy), [v, setV] = useState(auto), [no, setNo] = useState(lastNo), [said, setSaid] = useState<Record<string, boolean>>({}), [, start] = useTransition();
  const save = (key: string, set: Parameters<typeof moneyRules>[0]) => start(async () => { const ok = await moneyRules(set); setSaid({ [key]: ok }); });
  const Says = ({ at }: { at: string }) => <span role="status" className={`ml-3 text-[17px] font-semibold ${said[at] ? "text-ok-ink" : "text-bad-ink"}`}>{at in said && (said[at] ? x.saved : LANGS[lang].form.bad)}</span>;
  return (
    <div className="grid gap-8">
      <fieldset><legend className="text-[21px] font-bold">{x.payBy}<Says at="payBy" /></legend><div className="choices">{(["sent", "there"] as const).map((k) => <label key={k} className="choice"><input type="radio" name="payBy" checked={by === k} onChange={() => { setBy(k); save("payBy", { payBy: k }); }} /><span><b>{x.pays[k][0]}</b><small>{x.pays[k][1]}</small></span></label>)}</div></fieldset>
      <p><Link href="/settings/rules#weights" className="link link-tall">{LANGS[lang].weights.title}</Link></p>
      <div><label htmlFor="m-auto" className="text-[21px] font-bold">{x.auto}</label><Says at="auto" /><p className="soft mt-1">{x.autoLead}</p><input id="m-auto" inputMode="decimal" className="field mt-2 w-[180px]!" value={v} onChange={(e) => setV(e.target.value)} onBlur={() => { if (v !== auto) save("auto", { auto: v }); }} /></div>
      <div><label htmlFor="m-no" className="text-[21px] font-bold">{x.lastNo}</label><Says at="no" /><p id="m-no-l" className="soft mt-1">{x.lastNoLead}</p><input id="m-no" className="field mt-2 w-[260px]!" maxLength={30} autoComplete="off" value={no} aria-describedby="m-no-l" onChange={(e) => setNo(e.target.value)} onBlur={() => { if (no.trim() !== lastNo) start(async () => { const ok = await keepLastNo(no); setSaid({ no: ok }); }); }} /><p className="mt-2">{x.nextNo} <b className="money">{nextNo}</b></p></div>
    </div>
  );
}
