import Link from "next/link";
import { throwPaper, unsettle } from "@/app/actions";
import { FIELD_KEYS, type FieldKey } from "@/core/fields";
import { differences, likely } from "@/core/paper";
import { plain } from "@/core/places";
import type { Paper } from "@/db/papers";
import type { Load } from "@/db/work";
import { countryList, LANGS, type Lang } from "@/text";
import { routeOf } from "./bits";
import { Icon } from "./icons";
import { More } from "./more";
import { PaperFile } from "./paper-file";
import { PaperForm, type Row } from "./paper-form";
import { PaperWaits, ReadAgain } from "./paper-waits";
import { show } from "./show";

/** What a person looks for on a paper nobody has read. */
const LOOK: FieldKey[] = ["date", "ref", "kg", "ticket", "gross", "tare", "truck", "trailer", "material", "wasteCode"];
const ALL: FieldKey[] = ["date", "ref", "sender", "receiver", "fromPlace", "fromCountry", "toPlace", "toCountry", "material", "wasteCode", "kg", "ticket", "gross", "tare", "truck", "trailer", "carrier"];

type Props = { paper: Paper; loads: Load[]; lang: Lang; to: string | null; find: string; reads: "on" | "off" | "never"; next: "check" | "load"; skip?: string };

/** The paper on the left, one question about it on the right: which load is it, then which values are right. */
export function PaperCheck({ paper, loads, lang, to, find, reads, next, skip }: Props) {
  const all = LANGS[lang], t = all.paper, found = paper.found;
  const load = to === "new" ? null : (loads.find((l) => String(l.id) === (to ?? String(paper.loadId))) ?? null), fresh = to === "new";
  const link = (set: Record<string, string>) => `/paper/${paper.id}?${new URLSearchParams({ ...set, ...(next === "check" && { from: "check" }) })}`;
  const said = (f: FieldKey, v: string | number | null) => (v === null ? "" : f.endsWith("Country") ? String(v) : show(f, v, lang));

  const differ = load ? differences(found, load) : [];
  const rows: Row[] = fresh
    ? ALL.filter((f) => !["ticket", "gross", "tare"].includes(f) || found?.values[f]).map((field) => { const v = found?.values[field]; return { field, how: v ? "add" : "see", paper: v ? said(field, v.value) : "", quote: v?.quote ?? "", sure: v?.sure ?? true, table: "" }; })
    : !load ? []
      : found ? ALL.flatMap((f) => { const d = differ.find((x) => x.field === f); return d ? [{ field: f, how: d.table === null ? "add" as const : "differs" as const, paper: said(f, d.paper.value), quote: d.paper.quote, sure: d.paper.sure, table: said(f, d.table) }] : []; })
        : LOOK.map((field) => ({ field, how: "see", paper: "", quote: "", sure: true, table: said(field, load[field]) }));
  const same = load && found ? FIELD_KEYS.filter((f) => found.values[f] && !differ.some((d) => d.field === f)) : [];

  const text = `${paper.name}\n${paper.words}`, words = plain(find).split(" ").filter(Boolean);
  const near = likely(text, found, loads);
  const list = words.length ? loads.filter((l) => words.every((w) => plain([l.ref, l.sender, l.fromPlace, l.receiver, l.toPlace, l.material, l.carrier, l.truck, l.ticket, l.date && show("date", l.date, lang)].filter(Boolean).join(" ")).includes(w))).slice(0, 8).map((l) => ({ load: l, clues: [] as (typeof near)[number]["clues"] })) : near;
  const calm = paper.settled && !to && !!load;
  const waiting = reads === "on" && !found && !paper.trouble && !paper.settled;

  return (
    <div className="paper-beside">
      <PaperFile paper={paper} lang={lang} />
      <div className="min-w-0">
        {waiting && <PaperWaits lang={lang} />}
        {paper.trouble && !paper.settled && <p className="says says-bad mb-5 flex-wrap"><span className="flex-1 basis-[240px]">{t.trouble[paper.trouble]}</span>{reads === "on" && <ReadAgain id={paper.id} lang={lang} />}</p>}
        {calm ? (
          <>
            <h1>{t.kinds[paper.kind]}</h1>
            <p className="mt-3"><span className="soft">{t.forLoad}</span> <Link href={`/load/${load.id}`} className="link font-semibold">{routeOf(load, lang)}</Link>{load.date && `, ${show("date", load.date, lang)}`}{load.ref && `, ${load.ref}`}</p>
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
              <ul className="choices">
                {list.map(({ load: l, clues }) => (
                  <li key={l.id}><Link href={link({ load: String(l.id) })} className="choice text-ink! no-underline"><Icon name="loads" size={24} className="text-act" /><span><b>{routeOf(l, lang)}</b><small>{[l.date && show("date", l.date, lang), l.ref, l.kg !== null && `${show("kg", l.kg, lang)} ${all.kg}`, l.truck].filter(Boolean).join(", ")}</small>{clues.length > 0 && <small className="font-semibold text-act!">{clues.map((c) => t.clues[c]).join(", ")}</small>}</span></Link></li>
                ))}
              </ul>
            )}
            {words.length > 0 && !list.length && <p className="mt-4">{t.nothing}</p>}
            <form action={`/paper/${paper.id}`} role="search" className="mt-6">
              {next === "check" && <input type="hidden" name="from" value="check" />}
              <label htmlFor="find" className="font-semibold">{list.length ? t.find : t.findOne}</label>
              <div className="mt-2 flex flex-wrap gap-3"><input id="find" name="find" defaultValue={find} placeholder={t.findHint} className="field min-w-0 flex-1 basis-[200px]" autoComplete="off" /><button className="btn bg-sheet text-act hover:bg-tint">{all.loads.search}</button></div>
            </form>
            <p className="mt-5"><Link href={link({ load: "new" })} className="btn bg-sheet text-act hover:bg-tint"><Icon name="plus" size={20} />{t.fresh}</Link></p>
          </section>
        )}
        {found && <p className="soft mt-5">{{ lado: t.byLado, service: t.byService, example: t.byExample }[found.by]}</p>}
        {!found && reads === "off" && !paper.settled && <p className="soft mt-5">{t.noReader} <Link href="/settings/reader" className="link">{t.noReaderGo}</Link></p>}
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-line pt-3">
          {skip && <Link href={skip} className="link link-tall">{t.skip}</Link>}
          <More lang={lang} of={paper.name} items={[to ? { icon: "loads", text: t.other, href: link({}) } : !!paper.loadId && { icon: "repeat", text: t.free, go: unsettle.bind(null, paper.id) }, { icon: "bin", text: t.remove, sure: t.removeSure, yes: t.removeYes, go: throwPaper.bind(null, paper.id) }]} />
        </div>
      </div>
    </div>
  );
}
