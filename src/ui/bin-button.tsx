"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { takeFromBin } from "@/app/actions";
import { LANGS, type Lang } from "@/text";
import { Icon } from "./icons";

export function BackButton({ id, name, lang }: { id: number; name: string; lang: Lang }) {
  const t = LANGS[lang], [there, setThere] = useState(false), [busy, start] = useTransition();
  if (there) return <p role="status" className="soft">{t.bin.there}</p>;
  return <button type="button" className="btn btn-quiet btn-small" aria-label={`${t.load.back}: ${name}`} disabled={busy} onClick={() => start(async () => setThere((await takeFromBin(id)) === "there"))}>{t.load.back}</button>;
}
/** The way to the bin stands only where something is in it. */
export const BinLink = ({ n, lang }: { n: number; lang: Lang }) => (n ? <p className="mt-8"><Link href="/bin" className="link link-tall inline-flex items-center gap-2"><Icon name="bin" size={20} />{LANGS[lang].bin.link(n)}</Link></p> : null);
