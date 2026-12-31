"use client";

import { useState, useTransition } from "react";
import { closeBooks, dropEntry, keepTheirs, makeAccount, writeEntry } from "@/app/money-actions";
import type { AccountKind } from "@/core/books";
import { cleanMoney, sayMoney } from "@/core/money";
import { LANGS, type Lang } from "@/text";
import { Again, useDraft } from "./draft";
import { Icon } from "./icons";
import { SaysSaved, useSelfSave } from "./self-save";
import { Sure } from "./sure";

export const CloseMonth = ({ month, lang }: { month: string; lang: Lang }) => { const x = LANGS[lang].books, [no, setNo] = useState(false); return <><Sure label={x.closeIt} sure={x.closeSure} yes={x.closeIt} no={LANGS[lang].bill.keep} small go={async () => setNo(!(await closeBooks(month)))} />{no && <p role="alert" className="text-bad-ink">{x.before}</p>}</>; };
export const DropEntry = ({ id, lang }: { id: number; lang: Lang }) => { const x = LANGS[lang].books, [busy, start] = useTransition(); return <button type="button" className="link" disabled={busy} onClick={() => start(() => dropEntry(id))}>{x.remove}</button>; };

const empty = () => ({ account: "", debit: "", credit: "" });
export function HandEntry({ day, accounts, lang }: { day: string; accounts: { value: string; name: string }[]; lang: Lang }) {
  const x = LANGS[lang].books, f = LANGS[lang].form, [date, setDate] = useState(day), [text, setText] = useState(""), [rows, setRows] = useState([empty(), empty()]), [err, setErr] = useState<keyof typeof x.err | null>(null), [busy, start] = useTransition();
  const draft = useDraft({ date, text, rows }, { date: day, text: "", rows: [empty(), empty()] }, (d) => { setDate(d.date); setText(d.text); setRows(d.rows); }, { name: "/money/books" });
  const set = (n: number, k: "account" | "debit" | "credit", v: string) => setRows(rows.map((r, i) => (i === n ? { ...r, [k]: v } : r))), sum = (k: "debit" | "credit") => rows.reduce((n, r) => n + (cleanMoney(r[k]) ?? 0), 0), off = sum("debit") - sum("credit");
  return (
    <form onSubmit={(e) => { e.preventDefault(); draft.drop(); start(async () => { const r = await writeEntry({ date, text, moves: rows }); setErr(r); if (!r) { setText(""); setRows([empty(), empty()]); } }); }}>
      <Again found={draft.found} clear={draft.clear} lang={lang} />
      <div className="note"><div className="cell cell-4"><label htmlFor="e-date">{f.date}</label><input id="e-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></div><div className="cell cell-8"><label htmlFor="e-text">{x.text}</label><input id="e-text" required maxLength={300} value={text} onChange={(e) => setText(e.target.value)} /></div>
        {rows.map((r, n) => <div key={n} className="contents"><div className="cell cell-6 cell-wide"><label htmlFor={`e-a${n}`}>{x.acc}</label><select id={`e-a${n}`} value={r.account} onChange={(e) => set(n, "account", e.target.value)}><option value="" />{accounts.map((a) => <option key={a.value} value={a.value}>{a.name}</option>)}</select></div>
          {(["debit", "credit"] as const).map((k) => <div key={k} className="cell cell-3"><label htmlFor={`e-${k}${n}`}>{x[k]}</label><input id={`e-${k}${n}`} inputMode="decimal" value={r[k]} onChange={(e) => set(n, k, e.target.value)} /></div>)}</div>)}
      </div>
      <p className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2"><button type="button" className="link link-tall" onClick={() => setRows([...rows, empty()])}><Icon name="plus" size={18} className="mr-1" />{x.addRow}</button><span className={off ? "text-bad-ink" : "soft"}>{off ? x.differs(sayMoney(Math.abs(off), lang)) : x.balances}</span><button className="btn btn-small" disabled={busy || !!off || !sum("debit")}>{x.add}</button></p>
      <p role="alert" className={err ? "says says-bad mt-2" : ""}>{err && x.err[err]}</p>
    </form>
  );
}
/** Every program has its own numbers for accounts. Written here once, they stand in every file for it. */
export function Theirs({ accounts, theirs, lang }: { accounts: { value: string; name: string }[]; theirs: Record<string, string>; lang: Lang }) {
  const x = LANGS[lang].books, { v, set, bad, says, keep, form } = useSelfSave(Object.fromEntries(accounts.map((a) => [a.value, theirs[a.value] ?? ""])) as Record<string, string>, (some) => keepTheirs(some as Record<string, string>));
  return (
    <form {...form}>
      <ul className="rows">{accounts.map((a) => <li key={a.value} className="grid grid-cols-[minmax(0,1fr)_minmax(7em,11em)] items-center gap-4 py-1.5 pr-2 pl-5"><label htmlFor={`th-${a.value}`}>{a.name}</label><input id={`th-${a.value}`} value={v[a.value]} maxLength={20} autoComplete="off" placeholder={a.value} aria-invalid={bad.includes(a.value) || undefined} className={`field ${bad.includes(a.value) ? "is-bad" : ""}`} onChange={(e) => set({ [a.value]: e.target.value })} /></li>)}</ul>
      <SaysSaved says={says} keep={keep} lang={lang} />
    </form>
  );
}
export function NewAccount({ lang }: { lang: Lang }) {
  const x = LANGS[lang].books, f = LANGS[lang].form, [v, setV] = useState({ code: "", name: "", kind: "cost" as AccountKind }), [bad, setBad] = useState(false), [busy, start] = useTransition();
  return (
    <form onSubmit={(e) => { e.preventDefault(); start(async () => { const ok = await makeAccount(v); setBad(!ok); if (ok) setV({ ...v, code: "", name: "" }); }); }}>
      <div className="note"><div className="cell cell-3 cell-half"><label htmlFor="a-code">{x.code}</label><input id="a-code" required inputMode="numeric" value={v.code} onChange={(e) => setV({ ...v, code: e.target.value })} /></div><div className="cell cell-5"><label htmlFor="a-name">{x.name}</label><input id="a-name" required value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></div>
        <div className="cell cell-4"><label htmlFor="a-kind">{x.kind}</label><select id="a-kind" value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value as AccountKind })}>{(Object.keys(x.kinds) as AccountKind[]).map((k) => <option key={k} value={k}>{x.kinds[k]}</option>)}</select></div></div>
      <p className="mt-3 flex items-center gap-4"><button className="btn btn-small btn-quiet" disabled={busy}>{x.own}</button><span role="alert" className="text-bad-ink">{bad && f.bad}</span></p>
    </form>
  );
}
