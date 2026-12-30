import Link from "next/link";
import { sayMoney } from "@/core/money";
import type { Invoice } from "@/db/money";
import { LANGS, type Lang } from "@/text";
import { Icon } from "./icons";
import { day } from "./money-words";

/** Where an invoice stands. The word says the same as the colour. */
export function InvoiceTag({ i, lang }: { i: Invoice; lang: Lang }) {
  const m = LANGS[lang].money, left = (i.total ?? 0) - i.paid;
  if (i.step === "no") return <span className="tag tag-off">{m.steps.no}</span>;
  if (i.back) return <span className="tag tag-off">{i.creditOf ? m.credit : m.back}</span>;
  if (i.step === "wait") return i.open.length ? <span className="tag tag-wait"><Icon name="wait" size={17} />{m.asks(i.open.length)}</span> : <span className="tag tag-go">{m.fits}</span>;
  if ((i.total ?? 0) > 0 && left <= 0) return <span className="tag tag-ok"><Icon name="tick" size={17} />{m.paid}</span>;
  if (i.late) return <span className="tag bg-bad text-bad-ink"><Icon name="clock" size={17} />{m.late}</span>;
  if (i.paid) return <span className="tag tag-go">{m.part}</span>;
  return i.orderedAt ? <span className="tag tag-go">{m.ordered}</span> : <span className="tag tag-go">{i.way === "in" ? m.steps.yes : `${m.dueShort} ${day(i.due)}`}</span>;
}
export function InvoiceRow({ i, lang, says }: { i: Invoice; lang: Lang; says?: string }) {
  const m = LANGS[lang].money;
  return (
    <li><Link href={`/money/${i.id}`} className="row row-money">
      <span className="min-w-0"><b className="font-semibold break-words">{i.party ?? m.noParty}</b><span className="soft small block break-words">{[i.number ?? m.noNumber, day(i.date), i.way === "in" && i.due && `${m.dueShort} ${day(i.due)}`].filter(Boolean).join(", ")}</span>{says && <span className="small block font-semibold text-ask-ink">{says}</span>}</span>
      <span className="money">{i.total === null ? "" : sayMoney(i.total, lang, i.currency)}</span><InvoiceTag i={i} lang={lang} />
    </Link></li>
  );
}
/** Buttons that show a part of a list. */
export function Pills({ label, items, on }: { label: string; items: { key: string; name: string; n?: number; href: string }[]; on: string }) {
  return (
    <nav aria-label={label} className="flex flex-wrap gap-2">
      {items.map((x) => <Link key={x.key} href={x.href} scroll={false} aria-current={x.key === on ? "true" : undefined} className="pill">{x.name}{x.n !== undefined && <span>{x.n}</span>}</Link>)}
    </nav>
  );
}
export const Search = ({ action, hint, value, keep = {} }: { action: string; hint: string; value: string; keep?: Record<string, string> }) => (
  <form action={action} role="search" className="flex w-full gap-2 sm:w-auto">
    {Object.entries(keep).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
    <input name="find" defaultValue={value} aria-label={hint} placeholder={hint} className="field min-w-0 flex-1 sm:w-[280px]" />
    <button className="btn btn-quiet btn-small min-h-[48px]" aria-label={hint}><Icon name="search" size={20} /></button>
  </form>
);
