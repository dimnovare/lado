"use client";

import { useEffect, useRef, useState } from "react";
import { LANGS, type Lang } from "@/text";

const BEGIN = "lado-draft:", DAYS = 7;
/** Something new belongs to one company and one page. */
const place = (name: string) => `${BEGIN}${document.getElementById("content")?.dataset.room ?? ""}:${name || location.pathname + location.search}`;

/** Something new is typed for a while before it can be saved. Until then it waits in this browser, so a closed page does not lose it.
 *  now: what stands in the form. begin: how the form looks empty. put: fills the form. */
export function useDraft<T>(now: T, begin: T, put: (t: T) => void, { name = "", on = true }: { name?: string; on?: boolean } = {}) {
  const [found, setFound] = useState(false), ready = useRef(false), sent = useRef(""), empty = useRef(JSON.stringify(begin)), text = JSON.stringify(now);
  const drop = () => { sent.current = text; try { localStorage.removeItem(place(name)); } catch { /* a browser that keeps nothing */ } setFound(false); };
  useEffect(() => {
    if (!on) return;
    try {
      const was = JSON.parse(localStorage.getItem(place(name)) ?? "null") as { at: number; text: string } | null;
      if (was && Date.now() - was.at < DAYS * 86_400_000 && was.text !== empty.current) { put(JSON.parse(was.text)); setFound(true); }
    } catch { /* nothing usable */ }
    ready.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!on || !ready.current) return;
    const later = setTimeout(() => { if (text !== sent.current) try { if (text === empty.current) localStorage.removeItem(place(name)); else localStorage.setItem(place(name), JSON.stringify({ at: Date.now(), text })); } catch { /* full or switched off */ } }, 400);
    return () => clearTimeout(later);
  }, [text, name, on]);
  return { found, drop, clear: () => { drop(); put(JSON.parse(empty.current)); } };
}
/** Says that the text of last time is back, and lets somebody begin again. */
export const Again = ({ found, clear, lang }: { found: boolean; clear: () => void; lang: Lang }) => (
  <div role="status">{found && <p className="again"><span>{LANGS[lang].rare.back}</span><button type="button" className="link link-tall" onClick={clear}>{LANGS[lang].rare.empty}</button></p>}</div>
);
/** Nothing typed stays in the browser of somebody who has left. */
export const dropDrafts = () => { try { for (const k of Object.keys(localStorage)) if (k.startsWith(BEGIN)) localStorage.removeItem(k); } catch { /* nothing kept */ } };
