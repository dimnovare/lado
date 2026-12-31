import type { Metadata } from "next";
import Link from "next/link";
import { stepFor } from "@/core/check";
import { showDate, showKg } from "@/core/clean";
import { PACKAGING, pakisReport, pakisYears } from "@/core/pakis";
import { REGISTERS, type Register } from "@/core/registers";
import { idsOf } from "@/core/way";
import { db } from "@/db";
import { listCards, listOutlets, type Load } from "@/db/work";
import { routeOf } from "@/ui/bits";
import { Icon } from "@/ui/icons";
import { companyLoads, session } from "@/app/session";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.nav.send });
const FEW = 8;

export default async function Page() {
  const [{ t, lang, company }, loads] = await Promise.all([session(), companyLoads()]), base = await db();
  const [cards, outlets] = await Promise.all([listCards(base, company.id), listOutlets(base, company.id)]);
  const at = (r: Register, step: string) => loads.filter((l) => l.registers.includes(r) && stepFor(r, l) === step);
  const ready = loads.filter((l) => l.registers.some((r) => stepFor(r, l) === "ready")).length;
  const reports = outlets.PAKIS.how === "off" ? [] : pakisYears(loads).map((y) => pakisReport(loads, y, cards, outlets.PAKIS.recovery));
  const first = REGISTERS.find((r) => at(r, "ready").length);

  const Row = ({ l }: { l: Load }) => <li><Link className="row flex-nowrap!" href={`/load/${l.id}`}><span className="min-w-0"><b>{routeOf(l, lang)}</b> <span className="soft max-md:block md:ml-1.5">{l.date && showDate(l.date)}</span></span><span className="whitespace-nowrap">{l.kg !== null && `${showKg(l.kg)} ${t.kg}`}</span></Link></li>;
  const Group = ({ name, items }: { name?: string; items: Load[] }) => items.length > 0 && (
    <div className="mt-5 first:mt-0">
      {name && <h3 className="mb-2">{name}</h3>}
      <ul data-list={idsOf(items, FEW)} className="rows">{items.slice(0, FEW).map((l) => <Row key={l.id} l={l} />)}</ul>
      {items.length > FEW && <details className="group"><summary className="link link-tall list-none group-open:hidden">{t.send.more(items.length - FEW)}</summary><ul data-list={idsOf(items, FEW)} className="rows mt-2">{items.slice(FEW).map((l) => <Row key={l.id} l={l} />)}</ul></details>}
    </div>
  );

  return (
    <div>
      <h1>{t.send.title(ready)}</h1>
      <p className="lead">{t.send.lead}</p>
      <div className="mt-7 grid gap-3">
        {REGISTERS.map((r) => {
          const [go, wait, sent] = [at(r, "ready"), at(r, "waits"), at(r, "sent")], how = outlets[r].how, some = go.length + wait.length + sent.length > 0;
          return (
            <details key={r} className="reg" open={r === first}>
              <summary>
                <h2 className="reg-name">{r}</h2><span className="reg-what">{t.send.what[r]}</span>
                <span className="reg-tags">
                  {how === "off" && <span className="tag tag-off">{t.send.off}</span>}
                  {go.length > 0 && <span className="tag tag-go">{t.send.ready(go.length)}</span>}{wait.length > 0 && <span className="tag tag-wait">{t.send.waiting(wait.length)}</span>}{sent.length > 0 && <span className="tag tag-ok">{t.send.sent(sent.length)}</span>}
                  {r === "PAKIS" && reports.map((p) => <span key={p.year} className={`tag ${p.ready ? "tag-go" : "tag-wait"}`}>{t.send.pakis.year(p.year)}</span>)}
                </span>
                <span className="turn"><Icon name="down" /></span>
              </summary>
              <div className="reg-in">
                {r === "PAKIS" ? reports.map((p) => <Pakis key={p.year} report={p} />) : some && (
                  <>
                    {go.length > 0 && <p className="mb-4 max-w-[70ch]">{how === "button" || how === "self" ? t.send.chosen : t.send.hand}</p>}
                    <Group items={go} name={wait.length + sent.length ? t.send.groups.ready : undefined} />
                    <Group items={wait} name={t.send.groups.waits} /><Group items={sent} name={t.send.groups.sent} />
                  </>
                )}
                {!(r === "PAKIS" ? reports.length : some) && <p className="soft">{how === "off" ? t.reg.hows.off[1] : t.send.nothing}</p>}
                <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2">
                  {go.length > 0 && <a className="btn btn-small" href={`/send/${r.toLowerCase()}.xlsx`}>{t.send.download(go.length)}</a>}
                  <Link className="link link-tall" href={`/settings/out/${r.toLowerCase()}`}>{t.send.how(r)}</Link>
                </div>
              </div>
            </details>
          );
        })}
      </div>
    </div>
  );
}

async function Pakis({ report: p }: { report: ReturnType<typeof pakisReport> }) {
  const { t } = await session(), x = t.send.pakis;
  return (
    <section className="mt-2 mb-8">
      <h3>{x.year(p.year)}</h3>
      {p.lines.length > 0 && (
        <table className="mt-3 w-full text-left max-md:block">
          <thead className="border-b-2 border-rule text-[16px] text-soft max-md:hidden"><tr>{[x.company, x.waste, x.kg, x.recovery].map((h, i) => <th key={h} scope="col" className={`py-2 pr-4 font-semibold ${i === 2 ? "text-right" : i === 3 ? "pl-4" : ""}`}>{h}</th>)}</tr></thead>
          <tbody className="max-md:block">
            {p.lines.map((l) => (
              <tr key={l.name + l.waste} className="border-b border-line max-md:grid max-md:grid-cols-[1fr_auto] max-md:gap-x-4 max-md:py-2.5 md:[&>td]:py-2.5 md:[&>td]:pr-4">
                <td className="max-md:col-span-2"><b>{l.name}</b> {l.code ? <span className="soft ml-1.5">{l.code}</span> : <Link href="/settings/companies" className="tag tag-wait relative after:absolute after:-inset-y-2.5 after:inset-x-0">{x.noCode}</Link>}</td>
                <td>{t.reg.packaging[l.waste]} <span className="soft">{PACKAGING[l.waste]}</span></td>
                <td className="text-right whitespace-nowrap">{showKg(l.kg)}</td>
                <td className="max-md:col-span-2 md:pl-4">{l.recovery ?? <Link href="/settings/out/pakis" className="tag tag-wait relative after:absolute after:-inset-y-2.5 after:inset-x-0">{x.noRecovery}</Link>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {p.left.open > 0 && <p className="mt-3">{x.open(p.left.open)}</p>}
      {p.left.material > 0 && <p className="mt-3">{x.material(p.left.material)}</p>}
      {p.lines.length > 0 && !p.ready && <p className="mt-4">{x.fix}</p>}
      {p.ready && <><p className="soft mt-4 max-w-[72ch]">{x.check}{p.year > new Date().getFullYear() && ` ${x.future(p.year)}`}</p><a className="btn btn-small mt-4" href={`/send/pakis-${p.year}.csv`}>{x.file(p.year)}</a></>}
    </section>
  );
}
