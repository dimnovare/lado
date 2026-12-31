"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Children, createContext, Suspense, useContext, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import type { Lang } from "@/text";
import { keepList } from "./trail";

/** The language of the signed-in part, for the few pieces that stand there before the server has answered. */
const Tongue = createContext<Lang>("en");
export const Room = ({ lang, children }: { lang: Lang; children: React.ReactNode }) => <Tongue value={lang}>{children}</Tongue>;
export const useLang = () => useContext(Tongue);

// Where somebody is on the way to. Whatever is pressed is marked at once, before the next page has come.
let to: string | null = null;
const ears = new Set<() => void>();
const tell = (now: string | null) => { if (now !== to) { to = now; ears.forEach((f) => f()); } };
const listen = (f: () => void) => { ears.add(f); return () => { ears.delete(f); }; };
export const useGoing = () => useSyncExternalStore(listen, () => to, () => null);
/** The page that is on, or the one somebody has just pressed. */
export const useAt = () => { const at = usePathname(), going = useGoing(); return going?.split("?")[0] ?? at; };

/** A thin line at the top while the next page is fetched; what will change on this one grows pale. It comes only when the answer takes longer than a blink. */
function Line() {
  const path = usePathname(), q = useSearchParams(), here = q.size ? `${path}?${q}` : path, going = useGoing();
  useEffect(() => tell(null), [here]);
  useEffect(() => { document.body.toggleAttribute("data-going", !!going); if (!going) return; const late = setTimeout(() => tell(null), 15_000); return () => clearTimeout(late); }, [going]);
  useEffect(() => {
    // The links of the app have stopped the click themselves by now. A file, another site or a new tab goes its own way.
    const click = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest("a") : null;
      if (!a || !e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || a.origin !== location.origin) return;
      keepList(a);
      if (a.pathname + a.search !== location.pathname + location.search) tell(a.pathname + a.search);
    };
    window.addEventListener("click", click);
    return () => window.removeEventListener("click", click);
  }, []);
  return <div aria-hidden="true" className="going" hidden={!going} />;
}
export const Moving = () => <Suspense><Line /></Suspense>;

const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;
/** A row of pages with one marker: it slides to the page that is on instead of jumping there. */
export function Slides({ className, children }: { className?: string; children: React.ReactNode }) {
  const ul = useRef<HTMLUListElement>(null), stood = useRef(false);
  const place = useRef(() => {
    const el = ul.current, on = el?.querySelector<HTMLElement>("[aria-current]")?.parentElement;
    if (!el) return;
    if (!on?.offsetWidth) { el.removeAttribute("data-slides"); stood.current = false; return; }
    // It begins under its page and does not come flying in.
    el.dataset.slides = stood.current ? "moves" : "stands"; stood.current = true;
    for (const [k, v] of [["x", on.offsetLeft], ["y", on.offsetTop], ["w", on.offsetWidth], ["h", on.offsetHeight]] as const) el.style.setProperty(`--${k}`, `${v}px`);
    // On a phone the row is longer than the screen: the page that is on is always in sight.
    const box = el.scrollWidth > el.clientWidth ? el : el.parentElement!, left = on.offsetLeft, right = left + on.offsetWidth;
    if (box.scrollWidth > box.clientWidth && (right > box.scrollLeft + box.clientWidth - 20 || left < box.scrollLeft)) box.scrollLeft = left - (box.clientWidth - on.offsetWidth) / 2;
  }).current;
  useBeforePaint(place);
  useEffect(() => {
    const seen = new ResizeObserver(place);
    for (const li of [ul.current!, ...ul.current!.children]) seen.observe(li);
    return () => seen.disconnect();
  }, [place, Children.count(children)]);
  return <ul ref={ul} className={`slides ${className ?? ""}`}>{children}</ul>;
}
