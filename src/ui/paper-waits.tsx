"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";
import { readAgain } from "@/app/actions";
import { LANGS, type Lang } from "@/text";

/** Looks every few seconds whether the paper has been read, for two minutes at most. big: nothing else stands on the page yet, so grey lines hold the place of the answers. */
export function PaperWaits({ lang, big, self }: { lang: Lang; big?: boolean; self?: string }) {
  const t = LANGS[lang].paper, router = useRouter();
  useEffect(() => {
    let left = 48;
    const timer = setInterval(() => { if (left-- > 0) router.refresh(); else clearInterval(timer); }, 2500);
    return () => clearInterval(timer);
  }, [router]);
  if (!big) return <p role="status" className="calm-note mb-5"><span><b>{t.reading}</b> {t.readingText}</span></p>;
  return (
    <section>
      <h1 role="status">{t.reading}</h1><p className="lead">{t.readingText}</p>
      <div aria-hidden="true" className="note note-flow mt-7">{[62, 44, 70, 38, 56, 50, 34, 48].map((w, i) => <div key={i} className="cell cell-6 min-h-[70px] gap-2.5 px-3.5!"><span className="grey" style={{ width: "36%", height: 12 }} /><span className="grey" style={{ width: `${w}%`, height: 18 }} /></div>)}</div>
      {self && <p className="mt-5"><Link href={self} className="link link-tall">{t.dontWait}</Link></p>}
    </section>
  );
}

export function ReadAgain({ id, lang }: { id: number; lang: Lang }) {
  const [busy, start] = useTransition(), t = LANGS[lang].paper;
  return <button type="button" className="link link-tall" disabled={busy} onClick={() => start(() => readAgain(id))}>{busy ? t.reading : t.again}</button>;
}
