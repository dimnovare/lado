"use client";

import { useState, useTransition } from "react";
import { addRule, dropRule } from "@/app/actions";
import { KIND, type FieldKey } from "@/core/fields";
import { RULE_IF, RULE_THEN } from "@/core/rules";
import { LANGS, type Lang } from "@/text";
import { gone, Trash } from "./trash";

type Row = { id: number; field: FieldKey; value: string; thenField: FieldKey; thenValue: string; used: number };

export function RulesPanel({ rules, known, countries, lang }: { rules: Row[]; known: Partial<Record<FieldKey, string[]>>; countries: [string, string][]; lang: Lang }) {
  const t = LANGS[lang], x = t.rules;
  const [when, setWhen] = useState<FieldKey>("material"), [then, setThen] = useState<FieldKey>("wasteCode"), [bad, setBad] = useState<string[]>([]), [saved, setSaved] = useState<number | null>(null), [round, setRound] = useState(0), [busy, start] = useTransition();
  const word = (f: FieldKey) => t.field[f].toLocaleLowerCase(lang);
  const pick = (id: string, value: FieldKey, from: FieldKey[], set: (f: FieldKey) => void, label: string) => (
    <label className="block"><span className="font-semibold">{label}</span><select id={id} className="field mt-1.5" value={value} onChange={(e) => { set(e.target.value as FieldKey); setBad([]); }}>{from.map((f) => <option key={f} value={f}>{t.field[f]}</option>)}</select></label>
  );
  const box = (name: "value" | "thenValue", f: FieldKey) => {
    const wrong = bad.includes(name === "value" ? "value" : "thenValue") || bad.includes(f), set = { name, "aria-label": `${t.field[f]} ${x.is}`, "aria-invalid": wrong, className: `field mt-1.5 ${wrong ? "is-bad" : ""}`, onInput: () => setBad([]) };
    return (
      <label className="block"><span className="font-semibold">{x.is}</span>
        {KIND[f] === "country" ? <select key={f} {...set} defaultValue=""><option value="" />{countries.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
          : <><input key={f} {...set} list={`r-${name}`} autoComplete="off" /><datalist id={`r-${name}`}>{known[f]?.map((v) => <option key={v} value={v} />)}</datalist></>}
      </label>
    );
  };
  return (
    <>
      {rules.length ? (
        <ul className="rows mt-7">
          {rules.map((r) => (
            <li key={r.id}><div className="row">
              <span className="min-w-0 flex-1 basis-[280px]">{x.when} {word(r.field)} {x.is} <b>{r.value}</b>, {x.then} {word(r.thenField)} {x.is} <b>{r.thenValue}</b><span className="soft small block">{x.used(r.used)}</span></span>
              <Trash lang={lang} name={`${r.value}, ${r.thenValue}`} go={async () => { const was = await dropRule(r.id); if (was) gone(t.trash.removed(`${r.value}, ${r.thenValue}`), () => addRule(was)); }} />
            </div></li>
          ))}
        </ul>
      ) : <p className="soft mt-6 max-w-[62ch]">{x.none}</p>}
      <form key={round} className="mt-10" onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        start(async () => {
          const r = await addRule({ field: when, value: String(form.get("value") ?? ""), thenField: then, thenValue: String(form.get("thenValue") ?? "") });
          if (r && "bad" in r) { setBad(r.bad); setSaved(null); } else if (r) { setBad([]); setSaved(r.filled); setRound((n) => n + 1); }
        });
      }}>
        <h2>{x.add}</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {pick("r-when", when, RULE_IF, (f) => { setWhen(f); if (f === then) setThen(RULE_THEN.find((o) => o !== f)!); }, x.when)}{box("value", when)}
          {pick("r-then", then, RULE_THEN.filter((f) => f !== when), setThen, x.then)}{box("thenValue", then)}
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3"><button className="btn" disabled={busy}>{x.ok}</button><p role="status" className={`font-semibold ${bad.length ? "text-bad-ink" : "text-ok-ink"}`}>{bad.length ? x.bad : saved !== null ? x.saved(saved) : ""}</p></div>
        <p className="soft mt-4 max-w-[62ch]">{x.safe}</p>
      </form>
    </>
  );
}
