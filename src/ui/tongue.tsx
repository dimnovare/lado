"use client";

import { useEffect, useRef, useTransition } from "react";
import { choose } from "@/app/actions";
import { LANG_NAMES, LANGS, type Lang } from "@/text";
import { Flag } from "./flag";
import { Icon } from "./icons";
import { useShut } from "./shut";

/** The language for somebody who is not inside yet: a flag that opens the list of languages, each under its own name. */
export function Tongue({ lang }: { lang: Lang }) {
  const box = useRef<HTMLDetailsElement>(null), [busy, start] = useTransition(), name = LANG_NAMES.find(([l]) => l === lang)![1];
  useShut(box);
  useEffect(() => { if (box.current) box.current.open = false; }, [lang]);
  return (
    <details ref={box} className={`tongue ${busy ? "opacity-60" : ""}`} onBlur={(e) => { if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false; }}>
      <summary aria-label={`${LANGS[lang].language}: ${name}`}><Flag lang={lang} size={22} /><Icon name="down" size={18} /></summary>
      <ul>
        {LANG_NAMES.map(([l, own]) => (
          <li key={l}><button type="button" lang={l} disabled={busy} aria-current={l === lang ? "true" : undefined} onClick={() => { if (l === lang) box.current!.open = false; else start(() => choose("lang", l)); }}><Flag lang={l} size={22} /><span>{own}</span>{l === lang && <Icon name="tick" size={18} />}</button></li>
        ))}
      </ul>
    </details>
  );
}
