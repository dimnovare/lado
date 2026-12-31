"use client";

import { useState } from "react";
import { CARD_KEYS, type Card } from "@/core/cards";
import { LANGS, type Lang } from "@/text";
import { CardForm } from "./card-form";
import { Icon } from "./icons";

/** One company in the list. Its card opens under the name. */
export function Firm({ name, card, loads, lacks, you, open: first, lang }: { name: string; card: Card; loads: number; lacks: number; you: boolean; /** it is the only one that was looked for */ open: boolean; lang: Lang }) {
  const t = LANGS[lang].firms, [open, setOpen] = useState(first), full = CARD_KEYS.every((k) => card[k]);
  return (
    <details className="group" open={first} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="row grid! grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1.5 list-none hover:bg-desk/60 md:grid-cols-[minmax(0,1fr)_auto_auto]">
        <span className="min-w-0"><b className="break-words">{name}</b>{you && <span className="tag tag-go ml-2.5">{t.you}</span>}<span className="soft small block">{[loads > 0 && t.inLoads(loads), card.code].filter(Boolean).join(", ")}</span></span>
        <span className="max-md:col-start-1 max-md:row-start-2 max-md:justify-self-start empty:hidden">{lacks > 0 ? <span className="tag tag-wait"><Icon name="wait" size={17} />{t.missing(lacks)}</span> : full ? <span className="tag tag-ok"><Icon name="tick" size={17} />{t.complete}</span> : null}</span>
        <span className="transition-transform group-open:rotate-180 max-md:col-start-2 max-md:row-start-1 md:col-start-3"><Icon name="down" /></span>
      </summary>
      {open && <div className="px-5 pt-1 pb-6"><CardForm name={name} keys={[...CARD_KEYS]} values={Object.fromEntries(CARD_KEYS.map((k) => [k, card[k] ?? ""]))} lang={lang} /></div>}
    </details>
  );
}
