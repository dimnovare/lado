"use client";

import { useState } from "react";
import { LANGS, type Lang } from "@/text";
import { Icon } from "./icons";

/** How many questions are left. total falls when an answer was saved, left falls also when a question was skipped. */
export function Progress({ left, total, lang }: { left: number; total: number; lang: Lang }) {
  const t = LANGS[lang].ask;
  const [most, setMost] = useState(total), [was, setWas] = useState({ left, total }), [saved, setSaved] = useState(false);
  if (was.left !== left || was.total !== total) { setWas({ left, total }); setSaved(total < was.total); if (total > most) setMost(total); }
  return (
    <>
      <p className="flex min-h-[27px] justify-between gap-4 text-soft"><span>{t.left(left)}</span><span role="status" className="flex items-center gap-1.5 font-semibold text-ok-ink">{saved && <><Icon name="tick" size={20} />{t.saved}</>}</span></p>
      <div className="bar" aria-hidden="true"><i style={{ width: `${Math.round(((most - left) / most) * 100)}%` }} /></div>
    </>
  );
}
