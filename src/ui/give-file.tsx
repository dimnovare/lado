"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useRef, useState, useTransition } from "react";
import { giveAny, giveFile } from "@/app/actions";
import { MAX_BYTES } from "@/core/limits";
import type { Taken } from "@/db/door";
import { LANGS, type Lang } from "@/text";
import { Icon } from "./icons";
import { smaller } from "./smaller";

const LISTS = ".xlsx,.xlsm,.csv,.txt,.tsv,.xls,.pdf", ANY = `${LISTS},.xml,.jpg,.jpeg,.png,.webp,.heic,.eml,.msg,image/*`;
/** small: a button beside some text. Otherwise the whole place to drop files on. load: papers for this load. */
export function GiveFile({ lang, what = "loads", small, load }: { lang: Lang; what?: "loads" | "companies"; small?: string; load?: number }) {
  const all = LANGS[lang], t = all.give, x = all.took, input = useRef<HTMLInputElement>(null), name = useId(), router = useRouter();
  const [error, setError] = useState(""), [over, setOver] = useState(false), [at, setAt] = useState<[number, number] | null>(null), [took, setTook] = useState<Taken[]>([]), [busy, start] = useTransition();
  const why = (w: Extract<Taken, { what: "no" }>["why"]) => (w in x.why ? x.why[w as keyof typeof x.why] : t.error[w as keyof typeof t.error]);

  // Files given while others are still being read join the same queue, so none is lost.
  const waiting = useRef<File[]>([]), running = useRef(false);
  const take = (list: FileList | null) => {
    waiting.current.push(...(list ?? []));
    if (input.current) input.current.value = "";
    if (running.current || !waiting.current.length) return;
    running.current = true; setError(""); setTook([]);
    start(async () => {
      const out: Taken[] = [];
      try {
        for (let n = 1, one = waiting.current.shift(); one; n++, one = waiting.current.shift()) {
          const all = n + waiting.current.length;
          setAt([n, all]);
          const file = what === "companies" ? one : await smaller(one), form = new FormData();
          if (file.size > MAX_BYTES) { out.push({ name: one.name, what: "no", why: "tooBig" }); continue; }
          form.set("file", file, one.name); form.set("what", what);
          if (load) form.set("load", String(load));
          if (what === "companies") { const r = await giveFile(form); if (r) out.push({ name: one.name, what: "no", why: r.error }); continue; }
          if (all > 1) form.set("straight", "yes");
          out.push(...(await giveAny(form)));
        }
      } finally { running.current = false; waiting.current = []; }
      setAt(null);
      const [only] = out;
      // One file with one thing to do: go there at once. Otherwise say what became of each.
      if (out.length === 1 && only.what === "table" && !only.counts) return router.push(`/give/${only.id}`);
      if (out.length === 1 && only.what === "paper" && !(load && only.settled)) return router.push(`/paper/${only.id}`);
      if (out.length === 1 && only.what === "invoice") return router.push(`/money/${only.id}`);
      if (out.length === 1 && only.what === "no") return setError(why(only.why));
      setTook(out);
    });
  };

  const reading = busy ? x.reading(...(at ?? [1, 1])) : "";
  const pick = <input ref={input} id={name} type="file" multiple={what === "loads"} accept={what === "loads" ? ANY : LISTS} tabIndex={-1} aria-label={t.choose} className="sr-only" onChange={(e) => take(e.target.files)} />;
  const says = <p role="alert" className={error ? "says says-bad mt-4" : ""}>{error}</p>;
  const papers = took.filter((f) => f.what === "paper" && !f.settled).length;
  const list = took.length > 0 && (
    <section className="mt-5" aria-live="polite">
      <h2 className="text-[21px]">{x.title(took.length)}</h2>
      <ul className="rows mt-3 text-left">
        {took.map((f, i) => (
          <li key={i}><div className="row">
            <span className="min-w-0 flex-1 basis-[260px]"><b className="break-all">{f.name}</b><span className={`small block ${f.what === "no" ? "text-bad-ink" : "soft"}`}>{f.what === "no" ? why(f.why) : f.what === "table" ? (f.counts ? x.table(f.counts.added, f.counts.known) : x.tableWaits) : f.what === "bank" ? x.bank(f.counts.added, f.counts.matched, f.counts.ask) : f.what === "invoice" ? (f.again ? x.again : x.invoice) : f.again ? x.again : f.settled ? x.paperDone : x.paperWaits}</span></span>
            {f.what === "table" && !f.counts && <Link href={`/give/${f.id}`} className="link link-tall">{x.look}</Link>}
            {f.what === "invoice" && <Link href={`/money/${f.id}`} className="link link-tall">{x.open}</Link>}
            {f.what === "bank" && <Link href="/money/bank" className="link link-tall">{x.open}</Link>}
            {f.what === "paper" && <Link href={`/paper/${f.id}`} className="link link-tall">{x.open}</Link>}
          </div></li>
        ))}
      </ul>
      {papers > 1 && <Link href="/check" className="btn mt-4">{x.next}</Link>}
    </section>
  );
  if (small) return <div><button type="button" disabled={busy} onClick={() => input.current?.click()} className={load ? "btn btn-quiet" : "btn"}>{busy ? reading : small}</button>{pick}{says}{list}</div>;
  return (
    <div className="give-files">
      <div onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files); }} className={`drop ${over ? "is-over" : ""}`}>
        <Icon name="give" size={40} className="text-act" />
        <p className="text-[24px] leading-tight font-[650] max-md:hidden">{t.drop}</p>
        <button type="button" disabled={busy} onClick={() => input.current?.click()} className="btn">{busy ? reading : t.choose}</button>
        <p className="soft max-w-[52ch]">{t.kinds}</p>
        {pick}
      </div>
      {says}{list}
    </div>
  );
}
