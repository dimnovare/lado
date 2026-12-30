"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { makeCompany, makePractice } from "@/app/actions";
import { LANGS, type Lang } from "@/text";

export function Welcome({ lang, countries }: { lang: Lang; countries: [string, string][] }) {
  const t = LANGS[lang].welcome, [bad, setBad] = useState(false), [busy, start] = useTransition();
  return (
    <div className="mt-9 grid gap-8 lg:grid-cols-[3fr_2fr] lg:gap-12">
      <form className="sheet px-6 py-6 md:px-8 md:py-8" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); start(async () => setBad(!(await makeCompany(String(f.get("name") ?? ""), String(f.get("country") ?? ""))))); }}>
        <h2>{t.make}</h2><p className="mt-1.5">{t.makeLead}</p>
        <label className="mt-5 block"><span className="font-semibold">{t.name}</span><input name="name" maxLength={120} autoComplete="organization" className={`field mt-1.5 ${bad ? "is-bad" : ""}`} aria-invalid={bad} onInput={() => setBad(false)} /></label>
        <label className="mt-4 block"><span className="font-semibold">{t.country}</span><select name="country" defaultValue="EE" className="field mt-1.5">{countries.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
        <p role="alert" className="mt-2 min-h-[27px] font-semibold text-bad-ink">{bad ? LANGS[lang].start.nameless : ""}</p>
        <button className="btn mt-1" disabled={busy}>{t.go}</button>
      </form>
      <div>
        <h2>{t.wait}</h2><p className="mt-1.5">{t.waitLead}</p><Link href="/today" prefetch={false} className="link link-tall mt-1">{t.check}</Link>
        <h2 className="mt-8 border-t border-line pt-7">{t.try}</h2><p className="mt-1.5">{t.tryLead}</p>
        <button type="button" className="btn btn-quiet mt-4" disabled={busy} onClick={() => start(() => makePractice())}>{t.tryGo}</button>
      </div>
    </div>
  );
}
