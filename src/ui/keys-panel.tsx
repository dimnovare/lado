"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { newKey, takeKey } from "@/app/actions";
import type { Key, May } from "@/db/keys";
import { showDate } from "@/core/clean";
import { LANGS, type Lang } from "@/text";
import { Icon } from "./icons";
import { Trash } from "./trash";

const KINDS: May[] = ["table", "give", "take", "look", "help"];

export function KeysPanel({ keys, lang, first = "table", local }: { keys: Key[]; lang: Lang; first?: May; /** a practice version, which nobody else can reach */ local: boolean }) {
  const t = LANGS[lang].keys, copy = LANGS[lang].load, help = LANGS[lang].assist;
  const [may, setMay] = useState<May>(first), [name, setName] = useState(""), [bad, setBad] = useState(false), [fresh, setFresh] = useState<{ secret: string; may: May } | null>(null), [copied, setCopied] = useState(false), [busy, start] = useTransition();
  return (
    <>
      {keys.length ? (
        <ul className="rows mt-7">
          {keys.map((k) => (
            <li key={k.id}><div className="row">
              <span className="min-w-0 flex-1 basis-[260px]"><b className="break-words">{k.name}</b><span className="soft small block">{t.may[k.may]}, {k.usedAt ? t.used(showDate(k.usedAt.slice(0, 10))) : t.unused}</span></span>
              <Trash lang={lang} name={k.name} label={t.takeAway} sure={`${k.name}: ${t.sure}`} yes={t.yes} go={() => takeKey(k.id)} />
            </div></li>
          ))}
        </ul>
      ) : <p className="soft mt-6">{t.none}</p>}

      {fresh ? (
        <section className="sheet mt-9 px-5 py-6 md:px-7" aria-live="polite">
          <h2>{fresh.may === "table" ? t.readyLink : t.ready}</h2>
          <code className="code mt-4">{fresh.secret}</code>
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
            <button type="button" className="btn" onClick={async () => { try { await navigator.clipboard.writeText(fresh.secret); setCopied(true); } catch { setCopied(false); } }}><Icon name={copied ? "tick" : "copy"} size={20} />{copied ? copy.copied : copy.copy}</button>
            <button type="button" className="link link-tall" onClick={() => { setFresh(null); setCopied(false); }}>{t.done}</button>
          </div>
          {fresh.may === "table" && <><p className="mt-4 max-w-[68ch]">{t.excel}</p><p className="mt-2 max-w-[68ch]">{local ? t.sheets : t.sheetsIn}</p></>}
          {(fresh.may === "look" || fresh.may === "help") && <p className="mt-4 max-w-[68ch]">{help.address}: <code className="font-mono break-all">{location.origin}/api/mcp</code>. {help.where}</p>}
          <p className="soft mt-3 max-w-[68ch]">{t.secret}</p>
        </section>
      ) : (
        <form className="mt-10" onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return setBad(true);
          start(async () => { const secret = await newKey(name, may); if (secret) { setFresh({ secret: may === "table" ? `${location.origin}/live/${secret}?lang=${lang}` : secret, may }); setName(""); } });
        }}>
          <fieldset>
            <legend className="text-[25px] leading-[1.15] font-bold">{t.fresh}</legend>
            <div className="choices">{KINDS.map((k) => <label key={k} className="choice"><input type="radio" name="may" checked={may === k} onChange={() => setMay(k)} /><span><b>{t.kinds[k][0]}</b><small>{t.kinds[k][1]}</small></span></label>)}</div>
          </fieldset>
          <label htmlFor="who" className="mt-5 block font-semibold">{t.who}</label>
          <div className="mt-2 flex flex-wrap gap-3">
            <input id="who" value={name} maxLength={80} autoComplete="off" className={`field min-h-[52px]! min-w-0 flex-1 basis-[260px] ${bad ? "is-bad" : ""}`} aria-invalid={bad} aria-describedby="who-n" onChange={(e) => { setName(e.target.value); setBad(false); }} />
            <button className="btn" disabled={busy}>{t.make}</button>
          </div>
          <p id="who-n" role={bad ? "alert" : undefined} className={`mt-2 ${bad ? "font-semibold text-bad-ink" : "soft"}`}>{bad ? t.nameless : t.whoHint}</p>
        </form>
      )}
      <p className="mt-9"><Link href="/settings/programs/help" className="link link-tall">{t.help}</Link></p>
    </>
  );
}
