"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { makeCompany, saveStart } from "@/app/actions";
import { TOOL_HREF, TOOLS, WORKS, type Tool, type Work } from "@/core/setup";
import { LANGS, type Lang } from "@/text";
import { Icon, type IconName } from "./icons";

const ICON: Record<Tool, IconName> = { excel: "file", sheets: "cloud", sharepoint: "company", scales: "scales", books: "program", mail: "send", paper: "photo", portal: "hand" };

/** Every tick is saved at once and the plan below follows it. */
export function StartForm({ lang, work: w0, uses: u0, countries, country }: { lang: Lang; work: Work[]; uses: Tool[]; countries: [string, string][]; country: string }) {
  const t = LANGS[lang].start, [work, setWork] = useState(w0), [uses, setUses] = useState(u0), [, save] = useTransition();
  const flip = <T,>(list: T[], one: T) => (list.includes(one) ? list.filter((x) => x !== one) : [...list, one]);
  const put = (w: Work[], u: Tool[]) => { setWork(w); setUses(u); save(() => saveStart({ work: w, uses: u })); };
  const also = [...new Set(WORKS.filter((k) => work.includes(k)).map((k) => t.also[k]))];
  return (
    <>
      <fieldset className="mt-9">
        <legend className="text-[25px] leading-[1.15] font-bold">{t.work}</legend><p className="soft mt-1">{t.several}</p>
        <div className="choices sm:grid-cols-2 lg:grid-cols-3">{WORKS.map((k) => <label key={k} className="choice"><input type="checkbox" checked={work.includes(k)} onChange={() => put(flip(work, k), uses)} /><span><b>{t.works[k][0]}</b><small>{t.works[k][1]}</small></span></label>)}</div>
      </fieldset>
      <fieldset className="mt-9">
        <legend className="text-[25px] leading-[1.15] font-bold">{t.uses}</legend><p className="soft mt-1">{t.several}</p>
        <div className="choices sm:grid-cols-2 lg:grid-cols-4">{TOOLS.map((k) => <label key={k} className="choice"><input type="checkbox" checked={uses.includes(k)} onChange={() => put(work, flip(uses, k))} /><b>{t.tools[k]}</b></label>)}</div>
      </fieldset>
      <section className="mt-11" aria-live="polite">
        <h2>{t.plan}</h2>
        {uses.length + work.length === 0 ? <p className="soft mt-2">{t.planNone}</p> : (
          <>
            {uses.length > 0 && <ul className="rows mt-4 max-w-[900px]">{TOOLS.filter((k) => uses.includes(k)).map((k) => <li key={k}><Link href={TOOL_HREF[k]} className="row"><Icon name={ICON[k]} size={26} className="text-act" /><span className="min-w-0 flex-1 basis-[260px]"><b>{t.tools[k]}</b><span className="soft block">{t.ways[k]}</span></span><span className={`tag ${TOOL_HREF[k] === "/settings/folder" ? "tag-off" : "tag-ok"}`}>{TOOL_HREF[k] === "/settings/folder" ? t.online : t.today}</span></Link></li>)}</ul>}
            {also.map((a) => <p key={a} className="mt-4 max-w-[72ch]">{a}</p>)}
          </>
        )}
      </section>
      <NewCompany lang={lang} countries={countries} country={country} />
    </>
  );
}

function NewCompany({ lang, countries, country }: { lang: Lang; countries: [string, string][]; country: string }) {
  const t = LANGS[lang].start, [open, setOpen] = useState(false), [bad, setBad] = useState(false), [busy, start] = useTransition();
  return (
    <section className="mt-12 border-t border-line pt-7">
      {!open ? <button type="button" className="btn btn-quiet" onClick={() => setOpen(true)}><Icon name="plus" size={20} />{t.another}</button> : (
        <form className="max-w-[760px]" onSubmit={(e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget);
          start(async () => setBad(!(await makeCompany(String(form.get("name") ?? ""), String(form.get("country") ?? "")))));
        }}>
          <h2>{t.another}</h2><p className="mt-1.5">{t.anotherLead}</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block"><span className="font-semibold">{t.name}</span><input name="name" maxLength={120} autoComplete="off" autoFocus className={`field mt-1.5 ${bad ? "is-bad" : ""}`} aria-invalid={bad} onInput={() => setBad(false)} /></label>
            <label className="block"><span className="font-semibold">{t.country}</span><select name="country" defaultValue={country} className="field mt-1.5">{countries.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3"><button className="btn" disabled={busy}>{t.make}</button><p role="alert" className="font-semibold text-bad-ink">{bad ? t.nameless : ""}</p></div>
        </form>
      )}
    </section>
  );
}
