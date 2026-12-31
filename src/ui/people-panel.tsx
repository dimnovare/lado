"use client";

import { useActionState, useState, useTransition } from "react";
import { askAgain, changePerson, letSomebodyIn, openDomain, takeBack } from "@/app/actions";
import { ROLES, type Role } from "@/core/people";
import type { People } from "@/db/people";
import { LANGS, type Lang } from "@/text";
import { Icon } from "./icons";
import { Trash, type UndoRow, UndoRows } from "./trash";

export function PeoplePanel({ lang, people, me, mine, can, address }: { lang: Lang; people: People; me: string; mine: string | null; can: boolean; address: string }) {
  const t = LANGS[lang].people, [said, add, busy] = useActionState(letSomebodyIn, null), [last, setLast] = useState(false), [wait, start] = useTransition();
  const change = (id: string, role: Role | null) => start(async () => setLast(!(await changePerson(id, role))));
  const pick = (name: string, value: string, on: (v: string) => void, none?: string) => <select aria-label={name} value={value} disabled={wait} onChange={(e) => on(e.target.value)} className="pick">{none && <option value="">{none}</option>}{ROLES.filter((r) => !none || r !== "owner").map((r) => <option key={r} value={r}>{t.roles[r][0]}</option>)}</select>;
  return (
    <>
      <UndoRows lang={lang} className="mt-7" items={[
        ...people.in.map((p): UndoRow => ({ id: p.id, name: p.email, row: (
          <div className="row"><Icon name="people" size={24} className="text-act" />
            <span className="min-w-0 flex-1 basis-[220px]"><b className="break-all">{p.email}</b>{p.id === me && <span className="soft"> ({t.you})</span>}<span className="soft block">{t.roles[p.role][1]}</span></span>
            {can ? <>{pick(`${t.role} ${p.email}`, p.role, (v) => change(p.id, v as Role))}<Trash lang={lang} name={p.email} label={t.remove} sure={`${t.removeSure}: ${p.email}?`} go={async () => setLast(!(await changePerson(p.id, null)))} /></> : <span className="tag tag-go">{t.roles[p.role][0]}</span>}
          </div>
        ) })),
        ...people.asked.map((p): UndoRow => ({ id: p.email, name: p.email, does: t.take, ...(can && { go: async () => { await takeBack(p.email); return () => askAgain(p.email, p.role); } }), row: (
          <div className="row"><Icon name="wait" size={24} className="text-soft" />
            <span className="min-w-0 flex-1 basis-[220px]"><b className="break-all">{p.email}</b><span className="soft block">{t.asked}, {t.roles[p.role][0].toLocaleLowerCase(lang)}</span></span>
          </div>
        ) })),
      ]} />
      <p role="alert" className="mt-2 font-semibold text-bad-ink">{last ? t.done.last : ""}</p>
      {can && (
        <>
          <form action={add} key={said && said.what !== "bad" ? said.at : "form"} className="mt-8">
            <h2>{t.add}</h2>
            <label className="mt-4 block max-w-[460px]"><span className="font-semibold">{t.email}</span><input type="email" name="email" required maxLength={200} autoComplete="off" className={`field mt-1.5 ${said?.what === "bad" ? "is-bad" : ""}`} /></label>
            <fieldset className="mt-5"><legend className="font-semibold">{t.role}</legend><div className="choices sm:grid-cols-2">{ROLES.map((r) => <label key={r} className="choice"><input type="radio" name="role" value={r} defaultChecked={r === "office"} /><span><b>{t.roles[r][0]}</b><small>{t.roles[r][1]}</small></span></label>)}</div></fieldset>
            <button className="btn mt-5" disabled={busy}>{t.go}</button>
          </form>
          <div role="status" className="mt-4">{said && said.what !== "last" && said.what !== "domain" && <p className={`font-semibold ${said.what === "bad" ? "text-bad-ink" : "text-ok-ink"}`}>{t.done[said.what]}</p>}{said?.what === "waits" && <p className="mt-1">{t.tell} <b className="break-all">{address}</b></p>}</div>
          <section className="mt-10 border-t border-line pt-8">
            <h2>{t.domain}</h2><p className="mt-2 max-w-[68ch]">{mine ? t.domainLead(mine) : t.domainNone}</p>
            {(mine || people.domain) && <div className="mt-4">{pick(t.domain, people.domainRole ?? "", (v) => start(async () => { await openDomain((v || null) as Role | null); }), t.domainOff)}{people.domain && <p className="soft mt-2">@{people.domain}</p>}</div>}
          </section>
        </>
      )}
    </>
  );
}
