"use client";

import { isLang, LANGS } from "@/text";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const said = typeof document === "undefined" ? "" : document.documentElement.lang, t = LANGS[isLang(said) ? said : "en"];
  return <section className="mx-auto max-w-[640px] py-10"><h1>{t.wrong}</h1><p className="lead">{t.wrongText}</p><button type="button" onClick={reset} className="btn mt-8">{t.retry}</button></section>;
}
