"use client";

import { useState, useTransition } from "react";
import { takeFromBin } from "@/app/actions";
import { LANGS, type Lang } from "@/text";

export function BackButton({ id, name, lang }: { id: number; name: string; lang: Lang }) {
  const t = LANGS[lang], [there, setThere] = useState(false), [busy, start] = useTransition();
  if (there) return <p role="status" className="soft">{t.bin.there}</p>;
  return <button type="button" className="btn btn-quiet btn-small" aria-label={`${t.load.back}: ${name}`} disabled={busy} onClick={() => start(async () => setThere((await takeFromBin(id)) === "there"))}>{t.load.back}</button>;
}
