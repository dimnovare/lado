import type { Metadata } from "next";
import Link from "next/link";
import { partyKey } from "@/core/cards";
import { isWeight, KIND } from "@/core/fields";
import { offer } from "@/core/rules";
import { db } from "@/db";
import { getPrefs } from "@/db/papers";
import { readerReady } from "@/db/reading";
import { known, listCardQuestions, listCards, listQuestions, prepareQuestion, type CardQuestion } from "@/db/work";
import { countryList } from "@/text";
import { LoadStrip, routeOf } from "@/ui/bits";
import { CardForm } from "@/ui/card-form";
import { PaperCheck } from "@/ui/paper-check";
import { Progress } from "@/ui/progress";
import { Question } from "@/ui/question";
import { show } from "@/ui/show";
import { companyLoads, openPapers, session } from "@/app/session";
import { Trail } from "@/ui/trail";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.nav.ask });

export default async function Page({ searchParams }: PageProps<"/check">) {
  const [{ t, lang, company, may }, loads, papers, q] = await Promise.all([session(), companyLoads(), openPapers(), searchParams]);
  const one = Number(q.load) || 0;
  const mine = one ? loads.filter((l) => l.id === one) : loads;
  // What is missing in the loads first: the route decides which registers want to know about the companies.
  const about = listQuestions(mine), // A paper may answer what is missing in its load, so papers come before everything else.
  all = [...(one ? papers.filter((p) => p.loadId === one) : papers), ...about, ...listCardQuestions(mine)];
  // n counts the skipped questions. An answered question leaves the list, so the next one takes its place.
  const n = Math.max(Math.trunc(Number(q.n)) || 0, 0);
  const link = (at: number) => { const p = new URLSearchParams({ ...(one && { load: String(one) }), ...(at && { n: String(at) }) }); return p.size ? `/check?${p}` : "/check"; };

  const at = one ? loads.find((l) => l.id === one) : null, trail = <Trail lang={lang} path={[[t.menu.loads, "/loads"], ...(at ? [[routeOf(at, lang), `/load/${one}`] as [string, string]] : [])]} here={t.trail.ask} />;

  if (n >= all.length) {
    return (
      <>{trail}<section className="empty">
        <h1>{all.length ? t.ask.skipped(all.length) : one ? t.ask.doneOne : loads.length ? t.ask.done : t.loads.empty}</h1>
        {!all.length && !one && <p className="mt-4 text-[20px]">{loads.length ? t.ask.doneText : t.loads.emptyText}</p>}
        <div className="mt-8 flex flex-wrap gap-3">
          {all.length ? <Link href={link(0)} className="btn">{t.ask.again}</Link> : one ? <Link href={`/load/${one}`} className="btn">{t.loads.openLoad}</Link> : loads.length ? <Link href="/send" className="btn">{t.ask.toSend}</Link> : <Link href="/give" className="btn">{t.nav.give}</Link>}
          <Link href="/loads" className="btn btn-quiet">{t.ask.toTable}</Link>
        </div>
      </section></>
    );
  }

  const now = all[n];
  if ("words" in now) {
    const prefs = await getPrefs(await db(), company.id);
    return <>{trail}<Progress left={all.length - n} total={all.length} lang={lang} /><PaperCheck paper={now} loads={loads} lang={lang} to={null} find="" self={false} owner={may("company")} others={papers.length - 1} reads={prefs.reader && readerReady() ? "on" : "off"} next="check" skip={link(n + 1)} /></>;
  }
  if (!("field" in now)) return <CompanyQuestion trail={trail} q={now} left={all.length - n} total={all.length} skip={link(n + 1)} />;
  const { load, field, why, suggestion, inFile, alsoFills } = await prepareQuestion(await db(), company.id, loads, now);
  const place = field === "fromCountry" ? load.fromPlace : field === "toCountry" ? load.toPlace : null;
  const kind = KIND[field], r = suggestion?.reason;
  const because = !r ? "" : r.key === "town" ? t.ask.town : r.key === "same" ? t.ask.same(r.n!, r.of!, r.by!.map((f) => t.field[f].toLocaleLowerCase(lang)).join(t.ask.and)) : r.key === "scales" ? t.ask.scales : "";
  const always = why === "missing" ? offer(field, load) : null, keeps = why === "heavy" || why === "scales";
  return (
    <div>
      {trail}<Progress left={all.length - n} total={all.length} lang={lang} />
      <div className="beside">
        <section className="ask">
          <h1>{keeps ? t.ask.heavy(show("kg", load.kg, lang)) : t.ask.title(field, place)}</h1>
          {keeps && <p className="mt-3">{why === "heavy" ? t.ask.heavyWhy : t.ask.scalesWhy(show("gross", load.gross, lang), show("tare", load.tare, lang))}</p>}
          {inFile && <p className="mt-3">{t.ask.inFile(inFile)}</p>}
          <Question key={`${load.id}-${field}-${why}`} id={load.id} field={field} lang={lang} skip={link(n + 1)}
            suggestion={suggestion ? { value: String(suggestion.value), shown: show(field, suggestion.value, lang) + (isWeight(field) ? ` ${t.kg}` : ""), because } : null}
            keep={keeps ? t.ask.keep(show("kg", load.kg, lang)) : null} hint={t.ask.badHint[kind]}
            always={always && { ...always, label: t.rules.always(t.field[always.field], show(always.field, always.value, lang)) }}
            choices={kind === "country" ? countryList(lang) : null}
            known={kind === "country" || isWeight(field) || field === "date" ? [] : known(loads, field).map((v) => show(field, v, lang))} />
          {alsoFills > 0 && <p className="mt-5">{t.ask.alsoFills(alsoFills)}</p>}
        </section>
        <aside className="sheet px-5 py-5 md:px-6 md:py-6">
          <h2 className="text-[20px]">{t.ask.load}</h2>
          <div className="mt-3"><LoadStrip load={load} lang={lang} asked={field} /></div>
          <Link href={`/load/${load.id}`} className="link mt-3 inline-flex min-h-[44px] items-center">{t.loads.openLoad}</Link>
        </aside>
      </div>
    </div>
  );
}

/** One question for a company, not one for each of its loads. */
async function CompanyQuestion({ trail, q, left, total, skip }: { trail: React.ReactNode; q: CardQuestion; left: number; total: number; skip: string }) {
  const { t, lang, company } = await session(), card = (await listCards(await db(), company.id)).get(partyKey(q.name));
  return (
    <div>
      {trail}<Progress left={left} total={total} lang={lang} />
      <div className="beside">
        <section className="ask">
          <h1>{t.ask.card(q.name)}</h1>
          <p className="mt-2.5 mb-5">{t.ask.cardWhy(q.loads.length, q.registers.join(", "))}</p>
          <CardForm key={`${q.name} ${q.keys.join()}`} name={q.name} keys={q.keys} values={Object.fromEntries(q.keys.map((k) => [k, card?.[k] ?? ""]))} lang={lang} question skip={skip} />
        </section>
        <aside className="grid gap-4">
          <div className="sheet px-5 py-5 md:px-6 md:py-6">
            <h2 className="text-[20px]">{t.ask.cardLoads}</h2>
            <ul className="mt-1 divide-y divide-line">
              {q.loads.slice(0, 3).map((l) => <li key={l.id}><Link href={`/load/${l.id}`} className="block py-2 hover:text-act"><b>{routeOf(l, lang)}</b><span className="soft small block">{[show("date", l.date, lang), l.kg !== null && `${show("kg", l.kg, lang)} ${t.kg}`].filter(Boolean).join(", ")}</span></Link></li>)}
            </ul>
            {q.loads.length > 3 && <p className="mt-2.5">{t.send.more(q.loads.length - 3)}</p>}
          </div>
          <div className="sheet px-5 py-4 md:px-6"><p>{t.ask.cardList}</p><Link href="/settings/companies" className="link link-tall">{t.ask.cardListGo}</Link></div>
        </aside>
      </div>
    </div>
  );
}
