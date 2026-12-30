"use client";

import { useState } from "react";
import { INSIDE, monthly, MONTHLY, MORE, NEEDS_PART, SALE_PARTS, type SalePart } from "@/core/plans";
import { LANGS, type Lang } from "@/text";

const LOADS = [300, 600, 900, 1500, 3000], PAPERS = [500, 1000, 1500, 2500, 5000];
export function PriceList({ lang }: { lang: Lang }) {
  const x = LANGS[lang].site.prices, [on, setOn] = useState<SalePart[]>(["registers"]), [loads, setLoads] = useState(INSIDE.loads), [papers, setPapers] = useState(INSIDE.papers), num = (n: number) => n.toLocaleString("ru-RU");
  const flip = (p: SalePart) => setOn((now) => { const off = now.includes(p); return off ? now.filter((o) => o !== p && NEEDS_PART[o] !== p) : [...new Set([...now, p, ...(NEEDS_PART[p] ? [NEEDS_PART[p]!] : [])])]; });
  return (
    <div className="prices">
      <ul className="grid content-start gap-2">{SALE_PARTS.map((p) => { const need = NEEDS_PART[p]; return <li key={p}><label className="choice choice-row"><input type="checkbox" checked={on.includes(p)} disabled={p === "registers"} onChange={() => flip(p)} /><span><b>{x.parts[p][0]}</b><small>{x.parts[p][1]}</small>{(p === "registers" || need) && <small className="font-semibold">{p === "registers" ? x.always : x.with(x.parts[need!][0])}</small>}</span><span className="money">{MONTHLY[p]} €</span></label></li>; })}</ul>
      <div className="sheet total">
        <div className="grid gap-4">
          <span><label htmlFor="p-loads">{x.loads}</label><select id="p-loads" className="field mt-1" value={loads} onChange={(e) => setLoads(Number(e.target.value))}>{LOADS.map((n) => <option key={n} value={n}>{x.upTo(num(n))}</option>)}</select></span>
          <span><label htmlFor="p-papers">{x.papers}</label><select id="p-papers" className="field mt-1" value={papers} onChange={(e) => setPapers(Number(e.target.value))}>{PAPERS.map((n) => <option key={n} value={n}>{x.upTo(num(n))}</option>)}</select></span>
        </div>
        <p className="mt-6" aria-live="polite">{x.total}<b className="block text-[46px] leading-tight">{num(monthly(on, loads, papers))} €</b>{x.month}</p>
        <p className="soft small mt-4">{x.inside(INSIDE.loads, INSIDE.papers)} {x.over(MORE.loads.each, MORE.loads.euros, MORE.papers.each, MORE.papers.euros)} {x.vat}</p>
      </div>
    </div>
  );
}
