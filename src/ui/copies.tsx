"use client";

import { useState } from "react";
import { saveNumber } from "@/app/actions";
import type { Step } from "@/core/check";
import type { Register } from "@/core/registers";
import { LANGS, type Lang } from "@/text";
import { Icon } from "./icons";
import { SaysSaved, useSelfSave } from "./self-save";
import { GROUPS, type Group, type Value } from "./values";

export type Copy = { register: Register; step: Exclude<Step, "none">; number: string; missing: number; values: Value[]; says: string };

/** Three cells in a line. The first of a group, a name or a material, is the longest and takes the room that is left. */
const wide = (cells: Value[], i: number) => (i === 0 ? ["", "cell-12", "cell-8"][cells.length % 3] : "");
const FIRST = ["material", "wasteCode"];
const inGroup = (values: Value[], g: Group) => { const all = values.filter((v) => v.group === g); return [...FIRST.flatMap((k) => all.filter((v) => v.key === k)), ...all.filter((v) => !FIRST.includes(v.key))]; };

function Values({ values, lang }: { values: Value[]; lang: Lang }) {
  const t = LANGS[lang].load, [copied, setCopied] = useState("");
  const copy = async (key: string, text: string) => { try { await navigator.clipboard.writeText(text); setCopied(key); setTimeout(() => setCopied((now) => (now === key ? "" : now)), 1800); } catch { setCopied(""); } };
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <button type="button" className="btn btn-small" onClick={() => copy("all", values.filter((v) => v.value).map((v) => `${v.label}\t${v.value}`).join("\n"))}><Icon name={copied === "all" ? "tick" : "copy"} size={20} />{copied === "all" ? t.copied : t.copyAll}</button>
        <span className="soft">{t.copyOne}</span>
        <span role="status" className="sr-only">{copied && t.copied}</span>
      </div>
      {GROUPS.map((g) => ({ g, cells: inGroup(values, g) })).filter(({ cells }) => cells.length).map(({ g, cells }) => (
      <section key={g}>
      <h3 className="mt-5 mb-2 text-[18px]">{g === "load" ? t.title : LANGS[lang].field[g]}</h3>
      <div className="note">
        {cells.map((v, i) => v.value ? (
          <button key={v.key} type="button" aria-label={`${v.label}: ${v.value}`} className={`cell ${wide(cells, i)} ${copied === v.key ? "is-copied" : ""}`} onClick={() => copy(v.key, v.value)}>
            <span className="cell-name pr-10!">{v.short}</span><span className="cell-value">{v.value}</span><span className="cell-mark"><Icon name={copied === v.key ? "tick" : "copy"} size={18} /></span>
          </button>
        ) : <div key={v.key} className={`cell is-ask ${wide(cells, i)}`}><span className="cell-name text-ask-ink!">{v.short}</span><span className="cell-value font-normal!">{t.missing}</span></div>)}
      </div>
      </section>
      ))}
    </>
  );
}

/** The number a register gave. It saves itself, and with it the load counts as sent. */
function NumberOf({ id, register, number, lang }: { id: number; register: Register; number: string; lang: Lang }) {
  const t = LANGS[lang].load, { v, set, says, keep, form } = useSelfSave({ number }, async (_, all) => { await saveNumber(id, register, all.number); return []; });
  return (
    <form className="mt-6 max-w-[560px]" {...form}>
      <label htmlFor={`n-${register}`} className="font-semibold">{t.number(register)}</label>
      <input id={`n-${register}`} name="number" value={v.number} onChange={(e) => set({ number: e.target.value })} maxLength={60} autoComplete="off" className="field mt-2" aria-describedby={`n-${register}-h`} />
      <p id={`n-${register}-h`} className="soft small mt-2">{t.numberHint}</p>
      {says && <SaysSaved says={says} keep={keep} lang={lang} className="mt-1" />}
    </form>
  );
}

/** The copies under the load's note, each a step further in, like the coloured pages of a transport note. */
export function Copies({ id, copies, lang }: { id: number; copies: Copy[]; lang: Lang }) {
  const t = LANGS[lang].load;
  return (
    <div>
      {copies.map((c, i) => (
        <details key={c.register} className="copy" style={{ marginInline: `${(i + 1) * 10}px` }}>
          <summary>
            <h2 className="copy-name">{c.register}</h2>
            <span className={`tag ${{ sent: "tag-ok", ready: "tag-go", waits: "tag-wait" }[c.step]}`}>{c.step !== "ready" && <Icon name={c.step === "sent" ? "tick" : "wait"} size={17} />}{c.step === "sent" ? t.sent(c.number) : c.step === "ready" ? t.ready : t.waits(c.missing)}</span>
            <span className="turn ml-auto"><Icon name="down" /></span>
          </summary>
          <div className="copy-in">
            <p className="soft mb-4 max-w-[70ch]">{c.says}</p>
            <Values values={c.values} lang={lang} />
            <NumberOf id={id} register={c.register} number={c.number} lang={lang} />
          </div>
        </details>
      ))}
    </div>
  );
}
