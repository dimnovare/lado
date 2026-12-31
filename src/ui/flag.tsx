import { useId } from "react";
import type { Lang } from "@/text";

/** A language's flag as a small round sign. The word beside it says the language. */
export function Flag({ lang, size = 20 }: { lang: Lang; size?: number }) {
  const id = useId(), box = { width: size, height: size, className: "flag", "aria-hidden": true } as const;
  if (lang !== "en") return <svg viewBox="0 0 30 30" {...box}>{(lang === "et" ? ["#0072CE", "#000", "#fff"] : ["#fff", "#0039A6", "#D52B1E"]).map((c, i) => <rect key={c} y={i * 10} width="30" height="10" fill={c} />)}</svg>;
  return (
    <svg viewBox="15 0 30 30" {...box}>
      <clipPath id={id}><path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z" /></clipPath>
      <path d="M0,0 v30 h60 v-30 z" fill="#012169" />
      <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" strokeWidth="6" /><path d="M0,0 L60,30 M60,0 L0,30" clipPath={`url(#${id})`} stroke="#C8102E" strokeWidth="4" />
      <path d="M30,0 v30 M0,15 h60" stroke="#fff" strokeWidth="10" /><path d="M30,0 v30 M0,15 h60" stroke="#C8102E" strokeWidth="6" />
    </svg>
  );
}
