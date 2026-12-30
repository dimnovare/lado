import Link from "next/link";
import { partyKey, type Cards } from "@/core/cards";
import { showDate, showKg } from "@/core/clean";
import { showPct, type Off } from "@/core/slack";
import type { Load } from "@/db/work";
import { LANGS, type Lang } from "@/text";
import { routeOf } from "./bits";
import { OffButtons } from "./weights";

const signed = (n: number) => `${n > 0 ? "+" : "−"}${showKg(Math.abs(n))}`;
/** Loads whose receiver weighed something else, further apart than allowed. link: with the way to the load, for a list. */
export function OffWeights({ list, cards, office, lang, link = true }: { list: { load: Load; off: Off }[]; cards: Cards; office: boolean; lang: Lang; link?: boolean }) {
  const x = LANGS[lang].weights;
  return (
    <ul className="rows mt-4">{list.map(({ load: l, off }) => {
      const name = l.ref ?? routeOf(l, lang), loaded = showKg(l.kg!), there = showKg(l.there!), to = (l.receiver && cards.get(partyKey(l.receiver))?.email) || "";
      const mail = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(x.subject(name))}&body=${encodeURIComponent(x.letter(name, l.date ? showDate(l.date) : "", loaded, there, showKg(Math.abs(off.differ))))}`;
      return (
        <li key={l.id}><div className="row">
          <span className="min-w-0 flex-1 basis-[260px]">{link && <Link href={`/load/${l.id}`} className="link link-tall font-semibold no-underline! hover:underline!">{routeOf(l, lang)}</Link>}{link && <span className="soft small block">{[l.date && showDate(l.date), l.ref, l.receiver].filter(Boolean).join(", ")}</span>}<span className="block">{x.pair(loaded, there)}</span></span>
          <span className="grow basis-[170px] sm:grow-0"><b className="text-[21px] text-ask-ink">{signed(off.differ)} {x.unit}</b><span className="soft small block">{x.share(showPct(Math.round((Math.abs(off.differ) / l.kg!) * 10_000), lang), showKg(off.limit))}</span></span>
          {office && <OffButtons id={l.id} of={name} mail={mail} lang={lang} />}
        </div></li>
      );
    })}</ul>
  );
}
