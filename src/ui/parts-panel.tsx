"use client";

import { useOptimistic, useTransition } from "react";
import { setPart } from "@/app/actions";
import { PARTS, type Part } from "@/core/people";
import { LANGS, type Lang } from "@/text";
import { Icon, type IconName } from "./icons";

const ICON: Record<Part, IconName> = { trucks: "truck", deals: "deal", invoices: "money", books: "book", stock: "scales" };

export function PartsPanel({ lang, parts, can }: { lang: Lang; parts: Part[]; can: boolean }) {
  const t = LANGS[lang].parts, [on, flip] = useOptimistic(parts, (now: Part[], p: Part) => (now.includes(p) ? now.filter((x) => x !== p) : [...now, p])), [, start] = useTransition();
  const says = ([name, what, instead]: [string, string, string]) => <span className="min-w-0 flex-1 basis-[260px]"><b className="block text-[20px]">{name}</b><span className="block">{what}</span><span className="soft small block">{t.instead} {instead}</span></span>;
  return (
    <ul className="rows mt-7">
      {([["send", t.fixed.registers], ["paper", t.fixed.papers]] as [IconName, [string, string, string]][]).map(([icon, x]) => <li key={icon} className="row"><Icon name={icon} size={26} className="text-act" />{says(x)}<span className="tag tag-ok">{t.always}</span></li>)}
      {PARTS.map((p) => <li key={p} className="row"><Icon name={ICON[p]} size={26} className={on.includes(p) ? "text-act" : "text-soft"} />{says(t.list[p])}
        <button type="button" role="switch" aria-checked={on.includes(p)} aria-label={t.list[p][0]} disabled={!can} className="switch" onClick={() => start(async () => { flip(p); await setPart(p, !on.includes(p)); })}><span>{on.includes(p) ? t.on : t.off}</span></button></li>)}
      <li className="soft px-5 py-3">{t.needs}</li>
    </ul>
  );
}
