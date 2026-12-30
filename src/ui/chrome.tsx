"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { choose } from "@/app/actions";
import type { Part } from "@/core/people";
import { LANGS, type Lang } from "@/text";
import { dropDrafts } from "./draft";
import { Icon } from "./icons";
import { PAGE, pagesOf, type Page } from "./pages";

/** On a computer the pages stand in the header. On a phone five of them stand under the thumb and the rest behind the last one. */
export function Menu({ lang, open, parts, money }: { lang: Lang; open: number; parts: Part[]; money: boolean }) {
  const at = usePathname(), t = LANGS[lang], on = (p: Page) => p.at.some((a) => at === a || (at.startsWith(a) && (a.endsWith("/") || at[a.length] === "/" || a === "/deal")));
  const all = pagesOf(parts, money), few: Page[] = [PAGE.today, PAGE.loads, PAGE.give, money && parts.includes("invoices") ? PAGE.money : PAGE.send, PAGE.more], inMore = !few.slice(0, 4).some(on);
  const item = (p: Page, now: boolean) => (
    <li key={p.key}><Link href={p.href} aria-current={now ? "page" : undefined}><Icon name={p.icon} /><span>{t.menu[p.key]}</span>
      {p.key === "loads" && open > 0 && <span className="badge">{open > 99 ? "99+" : open}<span className="sr-only"> ({t.loads.questions(open)})</span></span>}
    </Link></li>
  );
  return (
    <>
      <nav className="menu menu-wide" aria-label="LADO"><ul>{all.map((p) => item(p, on(p)))}</ul></nav>
      <nav className="menu menu-thumb" aria-label={t.menu.more}><ul>{few.map((p) => item(p, p.key === "more" ? inMore : on(p)))}</ul></nav>
    </>
  );
}

const TABS = [["/settings", "flow"], ["/settings/start", "start"], ["/settings/parts", "parts"], ["/settings/companies", "companies"], ["/settings/rules", "rules"], ["/settings/programs", "programs"], ["/settings/people", "people"]] as const;
export function Tabs({ lang }: { lang: Lang }) {
  const at = usePathname(), t = LANGS[lang];
  const on = TABS.find(([href]) => href !== "/settings" && at.startsWith(href))?.[0] ?? "/settings";
  return <SubNav label={t.menu.set} items={TABS.map(([href, key]) => [href, t.set.tabs[key]])} on={on} />;
}
/** Pages inside a page. */
export const SubNav = ({ label, items, on }: { label: string; items: [string, string][]; on: string }) => (
  <nav aria-label={label} className="no-print"><ul className="tabs">{items.map(([href, name]) => <li key={href}><Link href={href} aria-current={href === on ? "page" : undefined}>{name}</Link></li>)}</ul></nav>
);

/** The company, the language and the way out, behind the name of the company. */
export function Account({ lang, company, companies, email }: { lang: Lang; company: { id: number; name: string }; companies: { id: number; name: string }[]; email: string }) {
  const t = LANGS[lang], box = useRef<HTMLDetailsElement>(null), at = usePathname(), [busy, start] = useTransition(), [leaving, leave] = useState(false);
  useEffect(() => { if (box.current) box.current.open = false; }, [at]);
  useEffect(() => {
    const shut = (e: Event) => { if (box.current?.open && (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current.contains(e.target as Node))) box.current.open = false; };
    document.addEventListener("pointerdown", shut); document.addEventListener("keydown", shut);
    return () => { document.removeEventListener("pointerdown", shut); document.removeEventListener("keydown", shut); };
  }, []);
  const out = async () => { leave(true); dropDrafts(); try { await fetch("/api/auth/sign-out", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }); } finally { location.assign("/"); } };
  return (
    <details ref={box} className={`account ${busy ? "opacity-60" : ""}`}>
      <summary aria-label={`${t.account.open}: ${company.name}`}><span className="truncate">{company.name}</span><Icon name="down" size={18} /></summary>
      <div className="account-in">
        <p className="soft small px-4 pt-1 pb-2 break-all">{email}</p>
        {companies.length > 1 && <ul aria-label={t.account.companies}>{companies.map((c) => <li key={c.id}><button type="button" disabled={busy} aria-current={c.id === company.id ? "true" : undefined} onClick={() => start(() => choose("company", String(c.id)))}><Icon name={c.id === company.id ? "tick" : "company"} size={20} />{c.name}</button></li>)}</ul>}
        <ul>
          <li><Link href="/settings"><Icon name="set" size={20} />{t.menu.set}</Link></li>
          <li><Link href="/settings/people"><Icon name="people" size={20} />{t.account.people}</Link></li>
          <li><Link href="/welcome?more=1"><Icon name="plus" size={20} />{t.account.another}</Link></li>
        </ul>
        <LangPick lang={lang} />
        <ul><li><button type="button" onClick={out} disabled={leaving}><Icon name="out" size={20} />{t.account.out}</button></li></ul>
      </div>
    </details>
  );
}

export function LangPick({ lang, short }: { lang: Lang; short?: boolean }) {
  const [busy, start] = useTransition();
  return (
    <div className={short ? "langs langs-short" : "langs"} role="group" aria-label={LANGS[lang].language}>
      {(short ? ([["en", "EN"], ["ru", "RU"]] as const) : ([["en", "English"], ["ru", "Русский"]] as const)).map(([v, name]) => <button key={v} type="button" lang={v} disabled={busy} aria-pressed={v === lang} onClick={() => start(() => choose("lang", v))}>{name}</button>)}
    </div>
  );
}
