import Link from "next/link";
import { bringBack, throwPaper, unsettle } from "@/app/actions";
import { FIELD_KEYS, type FieldKey } from "@/core/fields";
import { finds, nearest } from "@/core/find";
import { differences, likely } from "@/core/paper";
import type { Paper } from "@/db/papers";
import type { Load } from "@/db/work";
import { countryList, LANGS, type Lang } from "@/text";
import { routeOf } from "./bits";
import { Doing } from "./doing";
import { FindBox } from "./find-box";
import { Icon } from "./icons";
import { PaperFile } from "./paper-file";
import { PaperForm, type Row } from "./paper-form";
import { PaperWaits, ReadAgain } from "./paper-waits";
import { show } from "./show";
import { ToBin } from "./trash";

/** What a person looks for on a paper nobody has read. */
const LOOK: FieldKey[] = ["date", "ref", "kg", "ticket", "gross", "tare", "truck", "trailer", "material", "wasteCode"];
const ALL: FieldKey[] = ["date", "ref", "sender", "receiver", "fromPlace", "fromCountry", "toPlace", "toCountry", "material", "wasteCode", "kg", "ticket", "gross", "tare", "truck", "trailer", "carrier"];

type Props = { paper: Paper; loads: Load[]; lang: Lang; to: string | null; find: string; /** the person wants to read it without waiting for LADO */ self: boolean; reads: "on" | "off"; owner: boolean; others: number; next: "check" | "load"; skip?: string };

/** The paper on the left, one question about it on the right: which load is it, then which values are right. */
export function PaperCheck({ paper, loads, lang, to, find, self, reads, owner, others, next, skip }: Props) {
  const all = LANGS[lang], t = all.paper, found = paper.found;
  const unread = !found && !paper.trouble && !paper.settled && !to && !find && !self && !paper.loadId, waits = unread && reads === "on", asks = unread && reads === "off";
  // Without any load there is nothing to choose from: the paper itself becomes the first one.
  const fresh = to === "new" || (!loads.length && !paper.settled && !waits && !asks);
  const load = fresh ? null : (loads.find((l) => String(l.id) === (to ?? String(paper.loadId))) ?? null);
  const link = (set: Record<string, string>) => `/paper/${paper.id}?${new URLSearchParams({ ...set, ...(next === "check" && { from: "check" }) })}`;
  const said = (f: FieldKey, v: string | number | null) => (v === null ? "" : f.endsWith("Country") ? String(v) : show(f, v, lang));

  const differ = load ? differences(found, load) : [];
  const rows: Row[] = fresh
    ? ALL.filter((f) => !["ticket", "gross", "tare"].includes(f) || found?.values[f]).map((field) => { const v = found?.values[field]; return { field, how: v ? "add" : "see", paper: v ? said(field, v.value) : "", quote: v?.quote ?? "", sure: v?.sure ?? true, table: "" }; })
    : !load ? []
      : found ? ALL.flatMap((f) => { const d = differ.find((x) => x.field === f); return d ? [{ field: f, how: d.table === null ? "add" as const : "differs" as const, paper: said(f, d.paper.value), quote: d.paper.quote, sure: d.paper.sure, table: said(f, d.table) }] : []; })
        : LOOK.map((field) => ({ field, how: "see", paper: "", quote: "", sure: true, table: said(field, load[field]) }));
  const same = load && found ? FIELD_KEYS.filter((f) => found.values[f] && !differ.some((d) => d.field === f)) : [];

  const text = `${paper.name}\n${paper.words}`, near = likely(text, found, loads), fits = finds(find);
  const list = find ? loads.filter((l) => fits(l.ref, l.sender, l.fromPlace, l.receiver, l.toPlace, l.material, l.carrier, l.truck, l.ticket, l.date && show("date", l.date, lang))).slice(0, 8).map((l) => ({ load: l, clues: [] as (typeof near)[number]["clues"] })) : near;
  const meant = find && !list.length ? nearest(find, loads.flatMap((l) => [l.fromPlace, l.toPlace, l.sender, l.receiver, l.material].filter((x): x is string => !!x))) : null;
  const calm = paper.settled && !to, reading = reads === "on" && !found && !paper.trouble && !paper.settled, x = t.steps, here = paper.settled ? 4 : waits || asks ? 1 : 2;

  return (
    <>
    <Steps label={x.aria} at={here} names={[x.in, reads === "on" || found ? x.reads : x.self, x.check, x.table]} />
    <div className="paper-beside">
      <PaperFile paper={paper} lang={lang} read={reading} />
      <div className="min-w-0">
        {reading && <PaperWaits lang={lang} big={waits} self={waits ? link({ do: "self" }) : undefined} />}
        {paper.trouble && !paper.settled && <p className="says says-bad mb-5 flex-wrap"><span className="flex-1 basis-[240px]">{t.trouble[paper.trouble]}</span>{reads === "on" && <ReadAgain id={paper.id} lang={lang} />}</p>}
        {waits ? null : asks ? (
          <section>
            <h1>{t.who}</h1>
            <ul className="choices mt-6">
              <li>{owner ? <Link href={`/settings/reader?back=${encodeURIComponent(`/paper/${paper.id}${next === "check" ? "?from=check" : ""}`)}`} className="choice choice-go is-first"><Icon name="photo" size={26} /><span><b>{t.whoLado[0]}</b><small>{t.whoLado[1]} {t.whoOnce}</small></span></Link> : <div className="choice choice-go is-off"><Icon name="photo" size={26} /><span><b>{t.whoLado[0]}</b><small>{t.whoOwner}</small></span></div>}</li>
              <li><Link href={link({ do: "self" })} className="choice choice-go"><Icon name="hand" size={26} /><span><b>{t.whoYou[0]}</b><small>{t.whoYou[1]}</small></span></Link></li>
            </ul>
          </section>
        ) : calm ? (
          <>
            <h1>{t.kinds[paper.kind]}</h1>
            <p className="calm-note mt-5"><Icon name="tick" size={24} /><span>{load ? t.isIn : t.isInAlone}</span></p>
            {load && <p className="mt-4"><span className="soft">{t.forLoad}</span> <Link href={`/load/${load.id}`} className="link font-semibold">{routeOf(load, lang)}</Link>{load.date && `, ${show("date", load.date, lang)}`}{load.ref && `, ${load.ref}`}</p>}
            <p className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2">{load && <Link href={`/load/${load.id}`} className="btn">{all.loads.openLoad}</Link>}{others > 0 ? <Link href="/check" className="link link-tall">{t.nextOne(others)}</Link> : <Link href="/give" className="link link-tall">{all.load.next.more}</Link>}</p>
            {found && <dl className="note note-flow mt-6">{ALL.filter((f) => found.values[f]).map((f) => <div key={f} className="cell cell-6"><dt className="cell-name">{all.field[f]}</dt><dd className="cell-value">{show(f, found.values[f]!.value, lang)}</dd></div>)}</dl>}
          </>
        ) : load || fresh ? (
          <>
            <h1>{fresh ? t.fresh : t.right}</h1>
            {load && (
              <div className="mt-3 mb-5 flex flex-wrap items-center gap-x-5">
                <p><span className="soft">{t.forLoad}</span> <Link href={`/load/${load.id}`} className="link font-semibold">{routeOf(load, lang)}</Link>{load.date && `, ${show("date", load.date, lang)}`}{load.ref && `, ${load.ref}`}</p>
              </div>
            )}
            {fresh && <div className="mb-4" />}
            <PaperForm key={`${paper.id} ${load?.id ?? "new"} ${!!found}`} id={paper.id} to={load?.id ?? "new"} kind={paper.kind} rows={rows} same={same} lang={lang} countries={countryList(lang)} next={next} />
          </>
        ) : (
          <section className="ask">
            <h1>{t.which}</h1>
            {list.length > 0 && (
              <ul className="choices mt-5">
                {list.map(({ load: l, clues }) => (
                  <li key={l.id}><Link href={link({ load: String(l.id) })} className="choice choice-go"><Icon name="loads" size={24} /><span><b>{routeOf(l, lang)}</b><small>{[l.date && show("date", l.date, lang), l.ref, l.kg !== null && `${show("kg", l.kg, lang)} ${all.kg}`, l.truck].filter(Boolean).join(", ")}</small>{clues.length > 0 && <small className="font-semibold text-act!">{clues.map((c) => t.clues[c]).join(", ")}</small>}</span></Link></li>
                ))}
              </ul>
            )}
            {find && !list.length && <div className="mt-5"><p><b>{all.find.nothing(find)}</b></p>{meant && <p className="mt-2"><Link href={link({ do: "self", find: meant })} className="btn btn-small btn-white">{all.find.mean(meant)}</Link></p>}</div>}
            <div className="mt-6"><p className="mb-2 font-semibold">{list.length ? t.find : t.findOne}</p><FindBox lang={lang} name={list.length ? t.find : t.findOne} hint={all.loads.searchHint} at={link({ do: "self" })} className="is-wide" /></div>
            <p className="mt-6 border-t border-ask-line pt-5"><Link href={link({ load: "new" })} className={`btn ${list.length ? "btn-white" : ""}`}><Icon name="plus" size={20} />{t.fresh}</Link></p>
          </section>
        )}
        {found && <p className="soft mt-5">{{ lado: t.byLado, service: t.byService, example: t.byExample }[found.by]}</p>}
        {!found && !asks && reads === "off" && !paper.settled && owner && <p className="soft mt-5">{t.noReader} <Link href={`/settings/reader?back=/paper/${paper.id}`} className="link">{t.noReaderGo}</Link></p>}
        <div className="paper-end">
          {skip && <Link href={skip} className="link link-tall">{t.skip}</Link>}
          {to || self ? !!(load || fresh) && loads.length > 0 && <Link href={link({ do: "self" })} className="link link-tall">{t.other}</Link> : !!paper.loadId && <Doing className="link link-tall" go={unsettle.bind(null, paper.id)}>{t.free}</Doing>}
          <ToBin lang={lang} name={paper.name} words go={throwPaper.bind(null, paper.id)} back={bringBack} />
        </div>
      </div>
    </div>
    </>
  );
}

/** Where the paper is on its way into the table. */
const Steps = ({ label, at, names }: { label: string; at: number; names: string[] }) => (
  <ol className="steps" aria-label={label}>{names.map((name, i) => <li key={name} aria-current={i === at ? "step" : undefined} className={i < at ? "is-done" : ""}><i>{i < at ? <Icon name="tick" size={18} /> : i + 1}</i><span>{name}</span></li>)}</ol>
);
