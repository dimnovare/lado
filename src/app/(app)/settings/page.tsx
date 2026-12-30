import type { Metadata } from "next";
import Link from "next/link";
import { stepFor } from "@/core/check";
import { showDate } from "@/core/clean";
import { PARTY_FIELDS, partyKey } from "@/core/cards";
import { REGISTERS } from "@/core/registers";
import { db } from "@/db";
import { listKeys } from "@/db/keys";
import { listPapers } from "@/db/papers";
import { listOutlets, listSources } from "@/db/work";
import { Tabs } from "@/ui/chrome";
import { Icon, type IconName } from "@/ui/icons";
import { companyLoads, session } from "@/app/session";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.nav.set });
const ICON: Record<string, IconName> = { file: "file", paste: "paste", sheet: "cloud", program: "program" };

const Slip = ({ href, icon, name, says, tag, kind }: { href: string; icon: IconName; name: string; says: string; tag?: string; kind?: string }) => (
  <li><Link className="slip" href={href}><Icon name={icon} size={24} /><span><b>{name}</b><small>{says}</small></span>{tag && <span className={`tag ${kind}`}>{tag}</span>}</Link></li>
);

export default async function Page() {
  const [{ t, lang, company }, loads] = await Promise.all([session(), companyLoads()]), base = await db();
  const [ways, outlets, keys, papers] = await Promise.all([listSources(base, company.id), listOutlets(base, company.id), listKeys(base, company.id), listPapers(base, company.id)]);
  const byHand = loads.filter((l) => l.importId === null && l.sourceId === null).length;
  const firms = new Set(loads.flatMap((l) => PARTY_FIELDS.flatMap((f) => (l[f] ? [partyKey(l[f])] : [])))).size;
  const live = keys.filter((k) => k.may === "table").length, assist = keys.filter((k) => k.may === "look" || k.may === "help").length, programs = keys.length - live - assist;
  return (
    <>
      <Tabs lang={lang} />
      <h1>{t.set.title}</h1>
      <p className="lead">{t.set.lead}</p>
      <div className="flow mt-9">
        <h2>{t.set.in}</h2><h2>{t.set.out}</h2>
        <ul className="slips slips-in">
          {ways.map((w) => <Slip key={w.id} href={`/settings/in/${w.id}`} icon={ICON[w.kind]} name={w.name} says={`${t.set.kind[w.kind]}, ${w.lastAt ? t.set.last(showDate(w.lastAt.slice(0, 10))) : t.set.never}`} />)}
          {byHand > 0 && <Slip href="/load/new" icon="hand" name={t.set.byHand} says={t.set.loads(byHand)} />}
          <Slip href="/settings/reader" icon="photo" name={t.set.photos} says={papers.length ? t.set.papers(papers.length) : t.set.never} />
          <li><Link className="slip slip-add" href="/give"><Icon name="plus" size={24} /><span>{t.set.add}</span></Link></li>
        </ul>
        <Link className="hub" href="/loads"><strong>LADO</strong><span>{t.set.loads(loads.length)}<br />{t.set.companies(firms)}</span></Link>
        <ul className="slips slips-out">
          {REGISTERS.map((r) => {
            const mine = loads.filter((l) => l.registers.includes(r)), go = mine.filter((l) => stepFor(r, l) === "ready").length, wait = mine.filter((l) => stepFor(r, l) === "waits").length, off = outlets[r].how === "off";
            return <Slip key={r} href={`/settings/out/${r.toLowerCase()}`} icon={r === "PAKIS" ? "file" : "send"} name={r} says={r === "PAKIS" && !off ? t.set.file : t.set.how[outlets[r].how]} tag={off ? undefined : go ? t.send.ready(go) : wait ? t.send.waiting(wait) : undefined} kind={go ? "tag-go" : "tag-wait"} />;
          })}
          <Slip href="/settings/programs" icon="cloud" name={t.set.live} says={t.set.liveWhat} tag={live ? t.set.on : undefined} kind="tag-ok" />
          <Slip href="/settings/programs" icon="program" name={t.set.others} says={t.set.keys(programs)} />
          <Slip href="/settings/programs?may=look" icon="talk" name={t.assist.title} says={t.set.keys(assist)} />
        </ul>
      </div>
    </>
  );
}
