import Link from "next/link";
import { openIn } from "@/core/check";
import { showCode, showDate, showKg } from "@/core/clean";
import type { Load } from "@/db/work";
import { LANGS, type Lang } from "@/text";
import { Registers, routeOf } from "./bits";

/** A table on a computer, a list of notes on a tablet or a phone. The markup is one and the same. */
export function LoadsTable({ loads, lang, all }: { loads: Load[]; lang: Lang; all?: string }) {
  const t = LANGS[lang];
  const Missing = () => <span className="rounded bg-ask px-1.5 font-semibold text-ask-ink">{t.load.missing}</span>;
  return (
    <div className="sheet mt-4 overflow-hidden">
      <table className="w-full text-left max-lg:block">
        <thead className="border-b border-line text-[16px] text-soft max-lg:hidden">
          <tr>{[t.field.date, t.loads.route, t.loads.waste, t.field.kg, t.field.truck, t.loads.registers].map((h, i) => <th key={h} scope="col" className={`px-4 py-3 font-semibold first:pl-6 last:pr-6 ${i === 3 ? "text-right" : ""}`}>{h}</th>)}</tr>
        </thead>
        <tbody data-list={all} className="max-lg:block">
          {loads.map((l) => {
            const asks = new Set(openIn(l).map((q) => q.field));
            const gap = (f: Parameters<typeof asks.has>[0]) => l[f] === null && asks.has(f);
            return (
              <tr key={l.id} className="relative border-b border-line last:border-0 hover:bg-desk max-lg:grid max-lg:grid-cols-[1fr_auto] max-lg:gap-x-4 max-lg:gap-y-1 max-lg:px-4 max-lg:py-3.5 lg:[&>td]:px-4 lg:[&>td]:py-3 lg:[&>td:first-child]:pl-6 lg:[&>td:last-child]:pr-6">
                <td className="whitespace-nowrap max-lg:text-[16px] max-lg:text-soft">{l.date ? showDate(l.date) : <Missing />}</td>
                <td className="max-lg:order-first max-lg:col-span-2">
                  <Link href={`/load/${l.id}`} className="font-semibold after:absolute after:inset-0 hover:text-act">{routeOf(l, lang)}</Link>
                  {(l.sender || l.receiver) && <span className="block text-[16px] text-soft">{t.ask.fromTo(l.sender ?? t.ask.someone, l.receiver ?? t.ask.someone)}</span>}
                </td>
                <td className="max-lg:order-2 max-lg:col-span-2 max-lg:text-[16px]"><span className="whitespace-nowrap">{l.wasteCode ? showCode(l.wasteCode) : gap("wasteCode") ? <Missing /> : null}</span>{l.material && <span className="text-[16px] text-soft max-lg:ml-3 lg:block">{l.material}</span>}</td>
                <td className="whitespace-nowrap max-lg:order-1 max-lg:text-right lg:text-right">{l.kg !== null ? <span className={asks.has("kg") ? "rounded bg-ask px-1.5 font-semibold text-ask-ink" : ""}>{showKg(l.kg)}<span className="lg:hidden"> {t.kg}</span></span> : gap("kg") ? <Missing /> : null}</td>
                <td className="whitespace-nowrap max-lg:hidden">{l.truck ?? (gap("truck") ? <Missing /> : null)}</td>
                <td className="max-lg:order-3 max-lg:col-span-2 max-lg:mt-1"><Registers load={l} lang={lang} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
