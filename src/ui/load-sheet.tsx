"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { saveSheet } from "@/app/actions";
import { FIELD_KEYS, isField, isWeight, KIND, type FieldKey } from "@/core/fields";
import { LANGS, type Lang } from "@/text";
import { Again, useDraft } from "./draft";

type Props = { id: number | null; lang: Lang; values: Record<FieldKey, string>; asked: FieldKey[]; known: Partial<Record<FieldKey, string[]>>; countries: [string, string][]; weighed?: boolean };

/** The cells of the note, in the order they are printed. */
const CELLS: [FieldKey, string][] = [
  ["date", "cell-half"], ["ref", "cell-half"], ["kg", ""], ["material", "cell-8"], ["wasteCode", ""], ["sender", "cell-6 cell-wide"], ["receiver", "cell-6 cell-wide"],
  ["fromPlace", "cell-3"], ["fromCountry", "cell-3"], ["toPlace", "cell-3"], ["toCountry", "cell-3"], ["carrier", "cell-6 cell-wide"], ["truck", "cell-3"], ["trailer", "cell-3"],
];

/** Only for loads that went over scales; the others never see these. */
const SCALES: [FieldKey, string][] = [["gross", "cell-half"], ["tare", "cell-half"], ["ticket", ""]];

type Said = { field: FieldKey; how: "saved" | "bad" | "failed"; before: string; now: string };

/** A load that is in the table saves every cell by itself as soon as somebody leaves it, and only that cell, so two people never write over each other. A new load has one button. */
export function LoadSheet({ id, lang, values, asked, known, countries, weighed }: Props) {
  const t = LANGS[lang], form = useRef<HTMLFormElement>(null), was = useRef(values), sent = useRef<Partial<Record<FieldKey, string>>>({});
  const [bad, setBad] = useState<FieldKey[]>([]), [said, setSaid] = useState<Said | null>(null), [empty, setEmpty] = useState(false), [scales, setScales] = useState(!!weighed || SCALES.some(([f]) => values[f])), [busy, start] = useTransition();
  const [typed, setTyped] = useState<Partial<Record<FieldKey, string>>>({}), draft = useDraft(typed, {}, (d) => { setTyped(d); for (const f of FIELD_KEYS) { const el = cell(f); if (el) el.value = d[f] ?? ""; } if (SCALES.some(([f]) => d[f])) setScales(true); }, { on: !id });
  const cell = (f: FieldKey) => form.current?.elements.namedItem(f) as HTMLInputElement | HTMLSelectElement | null;
  const show = (f: FieldKey, v: string) => (KIND[f] === "country" ? (countries.find(([c]) => c === v)?.[1] ?? v) : v) || t.load.nothing;

  // What was kept is shown the way LADO writes it. A cell somebody is typing in is left alone.
  useEffect(() => {
    if (id) for (const f of FIELD_KEYS) { const el = cell(f); if (el && (el.value === was.current[f] || el.value === sent.current[f])) el.value = values[f]; }
    was.current = values; sent.current = {};
  }, [id, values]);
  // Text that is not kept yet is not lost by closing the page without a word.
  useEffect(() => {
    if (!id) return;
    const stay = (e: BeforeUnloadEvent) => { if (FIELD_KEYS.some((f) => { const el = cell(f); return el && el.value !== was.current[f] && el.value !== sent.current[f]; })) e.preventDefault(); };
    window.addEventListener("beforeunload", stay); return () => window.removeEventListener("beforeunload", stay);
  }, [id]);

  // "Saved" goes by itself after a while. "Put back" stays in the list of changes. What is not saved stays in sight.
  useEffect(() => { if (said?.how !== "saved") return; const gone = setTimeout(() => setSaid(null), 12_000); return () => clearTimeout(gone); }, [said]);

  const keep = (f: FieldKey, now: string) => {
    const before = was.current[f];
    if (now === before) { setBad((b) => b.filter((x) => x !== f)); return; }
    if (now === sent.current[f] || (bad.includes(f) && said?.field === f && said.now === now && said.how === "bad")) return;
    sent.current[f] = now;
    const data = new FormData(); data.set("id", String(id)); data.set(f, now);
    start(async () => {
      let how: Said["how"] = "failed";
      try { const r = await saveSheet(null, data); if (r && !r.lost) how = r.bad.length ? "bad" : "saved"; } catch { /* no connection: the text stays in its cell */ }
      if (how !== "saved") delete sent.current[f];
      setBad((b) => [...b.filter((x) => x !== f), ...(how === "bad" ? [f] : [])]); setSaid({ field: f, how, before, now });
    });
  };
  const back = (f: FieldKey) => { const el = cell(f); if (el) el.value = was.current[f]; setBad((b) => b.filter((x) => x !== f)); setSaid(null); };
  const leave = (el: EventTarget) => { if (id && (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) && isField(el.name)) keep(el.name, el.value); };

  return (
    <form ref={form} onInput={(e) => { const el = e.target as HTMLInputElement; if (!id && isField(el.name)) setTyped((o) => { const { [el.name as FieldKey]: _, ...rest } = o; return el.value ? { ...rest, [el.name]: el.value } : rest; }); }} onBlur={(e) => leave(e.target)} onChange={(e) => { if (e.target instanceof HTMLSelectElement) leave(e.target); }} onKeyDown={(e) => { if (id && e.key === "Enter" && e.target instanceof HTMLInputElement) { e.preventDefault(); leave(e.target); } }} onSubmit={(e) => {
      e.preventDefault();
      if (id) return;
      const now = new FormData(e.currentTarget); draft.drop();
      start(async () => { const r = await saveSheet(null, now); if (!r) return; setBad(r.bad); setEmpty(!Object.values(r.typed).some((v) => v?.trim())); if (r.bad.length) cell(r.bad[0])?.focus(); });
    }}>
      {draft.found && <Again found clear={draft.clear} lang={lang} />}
      <div className="note">
        {(scales ? [...CELLS, ...SCALES] : CELLS).map(([f, size]) => {
          const wrong = bad.includes(f), ask = asked.includes(f), note = wrong || (ask && values[f] !== "");
          const set = { id: f, name: f, defaultValue: id ? values[f] : (typed[f] ?? values[f]), "aria-invalid": wrong, "aria-describedby": note ? `${f}-n` : undefined };
          return (
            <div key={f} className={`cell ${size} ${wrong ? "is-bad" : ask ? "is-ask" : ""}`}>
              <label htmlFor={f}>{t.field[f]}</label>
              {KIND[f] === "country"
                ? <select {...set}><option value="">{ask ? t.load.missing : ""}</option>{countries.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
                : <input {...set} list={known[f]?.length ? `${f}-l` : undefined} autoComplete="off" inputMode={isWeight(f) ? "decimal" : undefined} placeholder={ask ? t.load.missing : undefined} />}
              {known[f]?.length ? <datalist id={`${f}-l`}>{known[f].map((v) => <option key={v} value={v} />)}</datalist> : null}
              {note && <p id={`${f}-n`} className={`cell-says ${wrong ? "" : "text-ask-ink"}`}>{wrong ? t.ask.badHint[KIND[f]] || t.ask.bad : values.gross && values.tare ? t.ask.scalesWhy(values.gross, values.tare) : t.ask.heavyWhy}</p>}
            </div>
          );
        })}
      </div>
      {!scales && <button type="button" className="link link-tall mt-2" onClick={() => setScales(true)}>{t.scales.show}</button>}
      {id ? (
        <div role="status">{said && (
          <div className="just">
            {said.how === "saved"
              ? <><p className="min-w-0 flex-1 basis-[240px]"><b className="text-ok-ink">{t.load.saved}</b> {t.field[said.field]}: {t.ask.fromTo(show(said.field, said.before), show(said.field, values[said.field] === said.before ? said.now : values[said.field]))}</p><button type="button" className="btn btn-quiet btn-small" disabled={busy} onClick={() => { const el = cell(said.field); if (el) el.value = said.before; keep(said.field, said.before); }}>{t.load.back}</button></>
              : <><p className="min-w-0 flex-1 basis-[240px] font-semibold text-bad-ink">{said.how === "bad" ? t.load.notKept(t.field[said.field]) : t.load.failed}</p>{said.how === "failed" && <button type="button" className="btn btn-small" disabled={busy} onClick={() => keep(said.field, cell(said.field)?.value ?? "")}>{t.load.again}</button>}<button type="button" className="link link-tall" onClick={() => back(said.field)}>{t.load.undo}</button></>}
          </div>
        )}</div>
      ) : (
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
          <button className="btn" disabled={busy}>{t.load.add}</button>
          <p role="alert" className="font-semibold text-bad-ink">{bad.length ? (empty ? t.load.empty : t.load.notSaved) : ""}</p>
        </div>
      )}
    </form>
  );
}

/** Takes one change in the list of changes back. raw is the value as LADO keeps it. */
export function PutBack({ id, field, raw, what, lang }: { id: number; field: FieldKey; raw: string; what: string; lang: Lang }) {
  const t = LANGS[lang].load, [busy, start] = useTransition();
  return <button type="button" className="link link-tall small ml-4" aria-label={`${t.back}: ${what}`} disabled={busy} onClick={() => { const data = new FormData(); data.set("id", String(id)); data.set(field, raw); start(async () => { await saveSheet(null, data); }); }}>{t.back}</button>;
}
