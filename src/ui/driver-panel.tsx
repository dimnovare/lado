"use client";

import { useRef, useState, useTransition } from "react";
import { driverPhoto, driverWeight } from "@/app/driver-actions";
import { DRIVER, type DriverLang } from "@/text/driver";
import { Icon } from "./icons";
import { smaller } from "./smaller";

export function DriverPanel({ token, lang, planned, photos, weight }: { token: string; lang: DriverLang; planned: boolean; photos: number; weight: string }) {
  const t = DRIVER[lang], input = useRef<HTMLInputElement>(null), [sent, setSent] = useState(photos), [kg, setKg] = useState(weight), [says, setSays] = useState<"" | "photo" | "photoBad" | "kg" | "kgBad">(""), [busy, start] = useTransition(), [what, setWhat] = useState<"photo" | "kg">("photo");
  const photo = (list: FileList | null) => { const files = [...(list ?? [])]; if (input.current) input.current.value = ""; if (files.length) start(async () => {
    setWhat("photo"); setSays("");
    try { for (const f of files) { const form = new FormData(); form.set("file", await smaller(f)); if (!(await driverPhoto(token, form))) return setSays("photoBad"); setSent((n) => n + 1); } setSays("photo"); } catch { setSays("photoBad"); }
  }); };
  return (
    <>
      <button type="button" className={`btn btn-huge ${sent ? "btn-quiet" : ""}`} disabled={busy} onClick={() => input.current?.click()}><Icon name="photo" size={30} />{busy && what === "photo" ? t.sending : sent ? t.again : planned ? t.ticket : t.photo}</button>
      <input ref={input} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-label={planned ? t.ticket : t.photo} onChange={(e) => photo(e.target.files)} />
      <p className="soft mt-2">{t.corners}</p>
      <p role="status" className={says === "photo" ? "says mt-3" : says === "photoBad" ? "says says-bad mt-3" : ""}>{says === "photo" ? t.thanks : says === "photoBad" ? t.fail : ""}</p>
      <form className="mt-8" onSubmit={(e) => { e.preventDefault(); start(async () => { setWhat("kg"); setSays(""); try { setSays((await driverWeight(token, kg)) ? "kg" : "kgBad"); } catch { setSays("kgBad"); } }); }}>
        <label htmlFor="kg" className="text-[21px] font-bold">{planned ? t.here : t.there}</label>
        <input id="kg" inputMode="decimal" autoComplete="off" value={kg} onChange={(e) => setKg(e.target.value)} className="field mt-2 min-h-[60px]! text-[26px]!" />
        <button className="btn btn-huge btn-quiet mt-3" disabled={busy || !kg.trim()}>{busy && what === "kg" ? t.sending : t.send}</button>
        <p role="status" className={says === "kg" ? "says mt-3" : says === "kgBad" ? "says says-bad mt-3" : ""}>{says === "kg" ? t.weightIn : says === "kgBad" ? t.bad : ""}</p>
      </form>
    </>
  );
}
