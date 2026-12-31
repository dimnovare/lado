"use client";

import { useEffect, useRef, useState } from "react";
import { Icon } from "./icons";

const LONG = 6, WRONG_MS = 900, RIGHT_MS = 800;
const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** The tick has its moment before the next page comes. */
export const rightSeen = () => new Promise<void>((go) => setTimeout(go, still() ? 0 : RIGHT_MS));

/** Six boxes drawn over one real field, so that the code offered by a phone and a pasted code work as anywhere else.
 *  A full code checks itself. A wrong one turns red and leaves the boxes empty for the next try; a right one closes into a tick. */
export function CodeBoxes({ label, wrong, right, busy, says, note, onFull }: { label: string; wrong: number; right: boolean; busy: boolean; says: string; note: string; onFull: (code: string) => void }) {
  const [code, setCode] = useState(""), [red, setRed] = useState(false), field = useRef<HTMLInputElement>(null), timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => { field.current?.focus(); }, []);
  useEffect(() => {
    if (!wrong) return;
    setRed(true); field.current?.focus(); field.current?.select();
    timer.current = setTimeout(() => { setRed(false); setCode(""); }, still() ? 400 : WRONG_MS);
    return () => clearTimeout(timer.current);
  }, [wrong]);
  const type = (typed: string) => {
    clearTimeout(timer.current); setRed(false);
    const v = typed.replace(/\D/g, "").slice(0, LONG);
    setCode(v);
    if (v.length === LONG && v !== code) onFull(v);
  };
  const at = Math.min(code.length, LONG - 1);
  return (
    <div>
      <label htmlFor="code" className="font-semibold">{label}</label>
      <div className={`code-in ${red ? "is-wrong" : ""} ${right ? "is-right" : ""} ${busy ? "is-busy" : ""}`}>
        <input ref={field} id="code" name="code" type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="one-time-code" value={code} readOnly={busy || right} aria-invalid={!!says} aria-describedby="code-says" onChange={(e) => type(e.target.value)} />
        <span className="code-boxes" aria-hidden="true">{Array.from({ length: LONG }, (_, i) => <span key={i} style={{ "--at": i } as React.CSSProperties} className={i === at && !red ? "is-next" : code[i] ? "is-full" : ""}>{code[i] ? <b>{code[i]}</b> : i === at ? <i /> : null}</span>)}</span>
        <span className="code-tick" aria-hidden="true"><Icon name="tick" size={34} /></span>
      </div>
      <p id="code-says" role={says ? "alert" : "status"} className={`mt-3 min-h-[27px] ${says ? "font-semibold text-bad-ink" : "soft"}`}>{says || note}</p>
    </div>
  );
}
