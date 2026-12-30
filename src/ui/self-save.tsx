"use client";

import { unstable_rethrow } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { LANGS, type Lang } from "@/text";
import { Icon } from "./icons";

export type Kept = "" | "saved" | "bad" | "failed";
type Words = Record<string, string>;

/** Whatever is already in LADO saves itself: when somebody leaves a place, everything that changed goes, and nothing else, so two people never write over each other.
 *  save gets only the changed places, and all of them together, and answers with the names of the ones it did not understand. The others are kept all the same.
 *  asks: places that do not go by themselves, because a change there undoes what somebody decided. They wait for sendAll. */
export function useSelfSave<T extends Words>(first: T, save: (changed: Partial<T>, all: T) => Promise<string[]>, { asks = [], off = false }: { asks?: readonly string[]; off?: boolean } = {}) {
  const [v, setV] = useState(first), [bad, setBad] = useState<string[]>([]), [says, setSays] = useState<Kept>(""), [busy, start] = useTransition();
  const typed = useRef(first), kept = useRef(first), going = useRef(false), again = useRef(false), everything = useRef(false);
  const different = (all = true) => Object.keys(typed.current).filter((k) => typed.current[k] !== kept.current[k] && (all || !asks.includes(k)));

  const run = async () => {
    if (going.current) { again.current = true; return; }
    going.current = true;
    try {
      do {
        again.current = false;
        let wrong: string[] = [], some = false;
        // A place LADO does not understand must not hold back the ones it does.
        for (let round = 0; round < 2; round++) {
          const now = typed.current, keys = different(everything.current).filter((k) => !wrong.includes(k));
          if (!keys.length) break;
          const part = Object.fromEntries(keys.map((k) => [k, now[k]])) as Partial<T>, no = await save(part, { ...kept.current, ...part });
          if (!no.length) { kept.current = { ...kept.current, ...part }; some = true; break; }
          wrong = [...wrong, ...no];
        }
        wrong = wrong.filter((k, i) => wrong.indexOf(k) === i); setBad(wrong); setSays(wrong.length ? "bad" : some ? "saved" : "");
      } while (again.current);
    } catch (e) { unstable_rethrow(e); setSays("failed"); /* no connection: the text stays where it is */ } finally { going.current = false; everything.current = false; }
  };
  const keep = () => { if (different(false).length) start(run); else { setBad([]); setSays((s) => (s === "saved" ? s : "")); } };
  const sendAll = () => { everything.current = true; start(run); };
  const undo = () => { typed.current = kept.current; setV(kept.current); setBad([]); setSays(""); };
  /** now: for a choice, which is ready as soon as it is made. */
  const set = (some: Partial<T>, now = false) => {
    typed.current = { ...typed.current, ...some }; setV(typed.current); setSays((s) => (s === "failed" ? s : "")); setBad((b) => b.filter((k) => !(k in some)));
    if (now) keep();
  };

  // LADO may write a value its own way, or somebody else may have changed it. A place that is being typed in is left alone.
  const text = JSON.stringify(first);
  useEffect(() => {
    const next: Words = { ...typed.current };
    for (const k of Object.keys(first)) if (next[k] === kept.current[k]) next[k] = first[k];
    kept.current = first; typed.current = next as T; setV(next as T);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  // Text that is not kept yet is not lost by closing the page without a word.
  useEffect(() => { const stay = (e: BeforeUnloadEvent) => { if (!off && different().length) e.preventDefault(); }; window.addEventListener("beforeunload", stay); return () => window.removeEventListener("beforeunload", stay); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [off]);

  const form = { onBlur: (e: React.FocusEvent) => { if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) keep(); }, onSubmit: (e: React.FormEvent) => { e.preventDefault(); keep(); } };
  return { v, set, bad, says, busy, keep, form, sendAll, undo, waits: asks.some((k) => v[k] !== first[k]) };
}

/** One quiet line where the Save button used to stand. */
export function SaysSaved({ says, lang, wrong, keep, className = "mt-3" }: { says: Kept; lang: Lang; wrong?: string; keep?: () => void; className?: string }) {
  const t = LANGS[lang].rare;
  return (
    <p role="status" className={`self-says ${says === "saved" ? "text-ok-ink" : says ? "text-bad-ink" : "soft"} ${className}`}>
      {says === "saved" && <Icon name="tick" size={19} />}{says === "" ? t.self : says === "saved" ? LANGS[lang].load.saved : says === "bad" ? (wrong ?? t.wrong) : LANGS[lang].load.failed}
      {says === "failed" && keep && <button type="button" className="btn btn-small" onClick={keep}>{LANGS[lang].load.again}</button>}
    </p>
  );
}
