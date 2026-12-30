"use client";

import { useState, useTransition } from "react";
import { setOutlet } from "@/app/actions";
import { PACKAGING, recoveryFor } from "@/core/pakis";
import { HOWS, STEPS, WAY, type How, type Register } from "@/core/registers";
import { LANGS, type Lang } from "@/text";

/** Every choice is saved at once; there is nothing to forget to save. */
export function OutletForm({ register: r, how, done, recovery, lang }: { register: Register; how: How; done: string[]; recovery: Record<string, string>; lang: Lang }) {
  const t = LANGS[lang].reg, [saved, setSaved] = useState(""), [, start] = useTransition();
  const [now, setNow] = useState({ how, done, recovery });
  const save = (where: string, next: Partial<typeof now>, set: Parameters<typeof setOutlet>[1]) => { setNow({ ...now, ...next }); setSaved(""); start(async () => { await setOutlet(r, set); setSaved(where); }); };
  const Saved = ({ at }: { at: string }) => <span role="status" className="ml-4 text-[18px] font-semibold text-ok-ink">{saved === at && t.saved}</span>;
  const words = (h: How) => (h === "hand" && WAY[r] === "file" ? t.fileHand : h === "button" && WAY[r] === "plugin" ? t.pluginButton : t.hows[h]);
  const steps = STEPS[r], codes = Object.keys(PACKAGING);
  return (
    <>
      <fieldset className="mt-9">
        <legend className="text-[25px] leading-[1.15] font-bold">{t.question}<Saved at="how" /></legend>
        <div className="choices">
          {HOWS[WAY[r]].map((h) => <label key={h} className="choice"><input type="radio" name="how" checked={now.how === h} onChange={() => save("how", { how: h }, { how: h })} /><span><b>{words(h)[0]}</b><small>{words(h)[1]}</small></span></label>)}
        </div>
      </fieldset>
      {steps.length > 0 && now.how !== "off" && (
        <section className="mt-10">
          <h2>{t.connect}<Saved at="step" /></h2>
          <p className="mt-1.5">{t.done(steps.filter((s) => now.done.includes(s.key)).length, steps.length)}</p>
          <ol className="choices">
            {steps.map((s) => {
              const [name, says] = t.steps[r][s.key], on = now.done.includes(s.key);
              return s.by === "you"
                ? <li key={s.key}><label className="choice"><input type="checkbox" checked={on} onChange={() => save("step", { done: on ? now.done.filter((k) => k !== s.key) : [...now.done, s.key] }, { step: s.key, on: !on })} /><span><b>{name}</b><small>{says}</small></span></label></li>
                : <li key={s.key} className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1.5 rounded-[6px] bg-tint/60 px-4 py-3.5"><span className="min-w-0 flex-1 basis-[300px]"><b>{name}</b><small className="soft block text-[16px]">{says} {t.lado}.</small></span><span className="tag tag-off">{t.notYet}</span></li>;
            })}
          </ol>
        </section>
      )}
      {r === "PAKIS" && now.how !== "off" && (
        <section className="mt-10">
          <h2>{t.recovery}<Saved at="recovery" /></h2>
          <p className="mt-1.5 mb-4 max-w-[64ch]">{t.recoveryLead}</p>
          <div className="note">
            {codes.map((c) => (
              <div key={c} className="cell cell-12">
                <label htmlFor={`r${c}`}>{t.packaging[c]}, {PACKAGING[c]}</label>
                <select id={`r${c}`} value={now.recovery[c] ?? ""} onChange={(e) => save("recovery", { recovery: { ...now.recovery, [c]: e.target.value } }, { waste: c, recovery: e.target.value })}>
                  <option value="">{t.recoveryNone}</option>
                  {recoveryFor(c).map((x) => <option key={x} value={x}>{x}, {t.recoveries[x]}</option>)}
                </select>
              </div>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
