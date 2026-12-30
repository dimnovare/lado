"use client";

import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";
import { readAgain } from "@/app/actions";
import { LANGS, type Lang } from "@/text";

/** Looks every few seconds whether the paper has been read, for two minutes at most. */
export function PaperWaits({ lang }: { lang: Lang }) {
  const t = LANGS[lang].paper, router = useRouter();
  useEffect(() => {
    let left = 48;
    const timer = setInterval(() => { if (left-- > 0) router.refresh(); else clearInterval(timer); }, 2500);
    return () => clearInterval(timer);
  }, [router]);
  return <p role="status" className="says mb-5 bg-tint! text-act!"><span><b>{t.reading}</b> {t.readingText}</span></p>;
}

export function ReadAgain({ id, lang }: { id: number; lang: Lang }) {
  const [busy, start] = useTransition(), t = LANGS[lang].paper;
  return <button type="button" className="link link-tall" disabled={busy} onClick={() => start(() => readAgain(id))}>{busy ? t.reading : t.again}</button>;
}
