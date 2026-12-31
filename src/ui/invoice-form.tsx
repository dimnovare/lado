"use client";

import { useRef, useState, useTransition } from "react";
import type { FormSaid } from "@/app/money-actions";
import { INVOICE_KINDS, sumUp, TAXES, type Way } from "@/core/invoice";
import { cleanInvoice, typedLine, type HeadKey, type LineKey, type TypedInvoice } from "@/core/invoice-form";
import { sayMoney } from "@/core/money";
import { COUNTRIES } from "@/core/places";
import { countryName, LANGS, type Lang } from "@/text";
import { Again, useDraft } from "./draft";
import { Icon } from "./icons";

type Pick = { value: string; name: string };
/** One invoice typed by hand or corrected. The sums are counted while typing and stay empty until somebody types others. */
export function InvoiceForm({ way, lang, start: first, rate, loads, accounts, parties = [], save, done }: { way: Way; lang: Lang; start: TypedInvoice; rate: number; loads: Pick[]; accounts: Pick[]; parties?: string[]; save: (t: TypedInvoice) => Promise<FormSaid>; done?: string }) {
  const f = LANGS[lang].form, m = LANGS[lang].money, b = LANGS[lang].bill, [v, setV] = useState(first), [bad, setBad] = useState<string[]>([]), [stop, setStop] = useState<"closed" | "paid" | "ordered" | null>(null), [busy, go] = useTransition(), box = useRef<HTMLFormElement>(null), draft = useDraft(v, first, setV, { on: !done });
  const head = (k: HeadKey, x: string) => setV((o) => ({ ...o, head: { ...o.head, [k]: x } })), line = (n: number, k: LineKey, x: string) => setV((o) => ({ ...o, lines: o.lines.map((l, i) => (i === n ? { ...l, [k]: x } : l)) }));
  const sums = sumUp(cleanInvoice("out", v).data.lines);
  const send = (e: React.FormEvent) => {
    e.preventDefault(); setBad([]); setStop(null); draft.drop();
    go(async () => {
      const r = await save(v);
      if (r && "bad" in r) { setBad(r.bad); requestAnimationFrame(() => box.current?.querySelector<HTMLElement>("[aria-invalid]")?.focus()); } else if (r) setStop(r.stop);
      else if (done) location.assign(done);
    });
  };
  const cell = (key: string, name: string, size: string, input: (p: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => React.ReactNode) => {
    const wrong = bad.includes(key), id = `i-${key}`;
    return <div key={key} className={`cell ${size} ${wrong ? "is-bad" : ""}`}><label htmlFor={id}>{name}</label>{input({ id, ...(wrong && { "aria-invalid": true as const, "aria-describedby": `${id}-says` }) })}{wrong && <p id={`${id}-says`} className="cell-says">{f.bad}</p>}</div>;
  };
  const h = (k: HeadKey, name: string, size: string, more: React.InputHTMLAttributes<HTMLInputElement> = {}) => cell(k, name, size, (p) => <input {...p} {...more} value={v.head[k]} onChange={(e) => head(k, e.target.value)} autoComplete="off" />);
  return (
    <form ref={box} onSubmit={send} className="grid gap-6">
      {draft.found && <Again found clear={draft.clear} lang={lang} />}
      <fieldset><legend className="mb-3 text-[21px] font-bold">{f.head}</legend>
        <div className="note">
          {h("party", way === "in" ? f.party : f.buyer, "cell-8", { list: "i-parties", required: true })}
          {cell("kind", f.kind, "cell-4", (p) => <select {...p} value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value })}>{INVOICE_KINDS.map((k) => <option key={k} value={k}>{m.kinds[k]}</option>)}</select>)}
          {way === "in" && h("number", f.number, "cell-4 cell-half")}
          {h("date", f.date, "cell-4 cell-half", { type: "date" })}{h("due", f.due, "cell-4 cell-half", { type: "date" })}
          {h("code", f.code, "cell-4 cell-half")}{h("vatNo", f.vatNo, "cell-4 cell-half")}
          {way === "in" ? <>{h("reference", f.reference, "cell-4 cell-half", { inputMode: "numeric" })}{h("iban", f.iban, "cell-12")}</> : <>{cell("country", f.country, "cell-8", (p) => <select {...p} value={v.head.country} onChange={(e) => head("country", e.target.value)}><option value="" />{COUNTRIES.map((c) => <option key={c} value={c}>{countryName(c, lang)}</option>)}</select>)}{h("address", f.address, "cell-12")}</>}
        </div>
        <datalist id="i-parties">{parties.map((p) => <option key={p} value={p} />)}</datalist>
      </fieldset>
      {v.lines.map((l, n) => {
        const c = (k: LineKey, name: string, size: string, more: React.InputHTMLAttributes<HTMLInputElement> = {}) => cell(`${n}.${k}`, name, size, (p) => <input {...p} {...more} value={l[k]} onChange={(e) => line(n, k, e.target.value)} autoComplete="off" />);
        return (
          <fieldset key={n}>
            <legend className="mb-2 flex w-full items-center justify-between gap-4 text-[18px] font-bold"><span>{f.line} {n + 1}</span>{v.lines.length > 1 && <button type="button" className="link link-tall font-normal" onClick={() => setV({ ...v, lines: v.lines.filter((_, i) => i !== n) })}>{f.drop}</button>}</legend>
            <div className="note">
              {c("text", f.text, way === "in" && loads.length ? "cell-6 cell-wide" : "cell-12")}
              {way === "in" && loads.length > 0 && cell(`${n}.loadId`, f.load, "cell-6 cell-wide", (p) => <select {...p} value={l.loadId} onChange={(e) => line(n, "loadId", e.target.value)}><option value="">{f.none}</option>{loads.map((x) => <option key={x.value} value={x.value}>{x.name}</option>)}</select>)}
              {c("qty", f.qty, "cell-2 cell-half", { inputMode: "decimal" })}{c("unit", f.unit, "cell-2 cell-half")}{c("price", f.price, "cell-2 cell-half", { inputMode: "decimal" })}{c("net", f.net, "cell-2 cell-half", { inputMode: "decimal", placeholder: "" })}
              {cell(`${n}.tax`, f.tax, "cell-2 cell-half", (p) => <select {...p} value={l.tax} onChange={(e) => line(n, "tax", e.target.value)}>{TAXES.map((x) => <option key={x} value={x}>{f.taxes[x]}</option>)}</select>)}
              {c("rate", f.rate, "cell-2 cell-half", { inputMode: "decimal", disabled: l.tax !== "home" })}
              {accounts.length > 0 && cell(`${n}.account`, f.account, "cell-12", (p) => <select {...p} value={l.account} onChange={(e) => line(n, "account", e.target.value)}><option value="">{f.usual}</option>{accounts.map((x) => <option key={x.value} value={x.value}>{x.name}</option>)}</select>)}
            </div>
          </fieldset>
        );
      })}
      <p><button type="button" className="btn btn-quiet btn-small" onClick={() => setV({ ...v, lines: [...v.lines, typedLine({ rate: String(rate) })] })}><Icon name="plus" size={20} />{f.add}</button></p>
      <fieldset><legend className="mb-3 text-[21px] font-bold">{f.totals}</legend>
        {way === "in" ? <div className="note">{(["net", "vat", "total"] as const).map((k) => h(k, m[k], "cell-4", { inputMode: "decimal", placeholder: sayMoney(sums[k], lang) }))}</div>
          : <dl className="sums">{(["net", "vat", "total"] as const).map((k) => <div key={k}><dt>{m[k]}</dt><dd className="money">{sayMoney(sums[k], lang)}</dd></div>)}</dl>}
      </fieldset>
      <div className="save"><button className="btn" disabled={busy}>{way === "out" ? LANGS[lang].sales.write : f.save}</button><span className="soft min-w-0 flex-1 basis-[240px]" role="status">{stop ? b[stop] : bad.length ? f.bad : way === "in" && done ? f.note : ""}</span></div>
    </form>
  );
}
