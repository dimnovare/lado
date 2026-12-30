import type { Metadata } from "next";
import Link from "next/link";
import { language, visitor } from "@/app/session";
import { PRICES_AGREED, SERVICES } from "@/core/plans";
import { isLocal } from "@/db/sign-in";
import { PriceList } from "@/ui/price-list";

export const generateMetadata = async (): Promise<Metadata> => { const { t } = await language(); return { title: t.site.prices.title, description: t.site.prices.lead }; };

export default async function Page() {
  const [{ lang, t }, who] = await Promise.all([language(), visitor()]), x = t.site.prices, shown = PRICES_AGREED || isLocal(), mail = process.env.LADO_MAIL;
  return (
    <section className="site-in">
      <h1>{x.title}</h1><p className="lead">{shown ? x.lead : x.askText}</p>
      {shown && !PRICES_AGREED && <p className="ask-note mt-6">{x.proposal}</p>}
      {shown ? <PriceList lang={lang} /> : <dl className="work">{Object.values(x.parts).map(([title, text]) => <div key={title}><dt>{title}</dt><dd>{text}</dd></div>)}</dl>}
      <h2 className="mt-14">{x.once}</h2>
      <dl className="work mt-5!">{SERVICES.map(([k, n]) => <div key={k}><dt>{x.services[k][0]}</dt><dd>{x.services[k][1]}</dd>{shown && <dd className="money">{k === "done" ? x.per(n) : x.from(n)}</dd>}</div>)}</dl>
      <p className="mt-10 flex flex-wrap gap-4"><Link href={who ? "/today" : "/sign-in"} className="btn">{who ? t.site.open : x.go}</Link>{mail && <a href={`mailto:${mail}?subject=LADO`} className="btn btn-quiet">{x.ask}</a>}</p>
    </section>
  );
}
