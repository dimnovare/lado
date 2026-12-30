"use client";

import { useState, useTransition } from "react";
import { givePasted, giveSheet, type GiveState, type SheetState } from "@/app/actions";
import { MAX_BYTES } from "@/core/limits";
import { LANGS, type Lang } from "@/text";
import { sheetSays } from "./sheet-says";

export function PasteForm({ lang }: { lang: Lang }) {
  const t = LANGS[lang].give, [state, setState] = useState<GiveState>(null), [busy, start] = useTransition();
  return (
    <form className="mt-7" onSubmit={(e) => {
      e.preventDefault();
      const text = String(new FormData(e.currentTarget).get("table") ?? "");
      if (text.length > MAX_BYTES) return setState({ error: "tooBig" });
      start(async () => setState(await givePasted(text)));
    }}>
      <label htmlFor="table" className="font-semibold">{t.pasteField}</label>
      <textarea id="table" name="table" rows={11} wrap="off" spellCheck={false} autoFocus className={`field mt-2 block text-[16px] whitespace-pre ${state ? "is-bad" : ""}`} aria-invalid={!!state} aria-describedby={state ? "table-n" : undefined} onChange={() => state && setState(null)} />
      <p id="table-n" role="alert" className={state ? "says says-bad mt-3" : ""}>{state && t.error[state.error]}</p>
      <button className="btn mt-5" disabled={busy}>{busy ? t.reading : t.pasteOk}</button>
    </form>
  );
}

export function SheetForm({ lang }: { lang: Lang }) {
  const t = LANGS[lang].give, [state, setState] = useState<SheetState>(null), [busy, start] = useTransition();
  const error = state && "error" in state ? state.error : null;
  return (
    <form className="mt-7" onSubmit={(e) => { e.preventDefault(); const link = String(new FormData(e.currentTarget).get("link") ?? ""); start(async () => setState(await giveSheet(link))); }}>
      <label htmlFor="link" className="font-semibold">{t.sheetField}</label>
      <input id="link" name="link" type="url" inputMode="url" autoComplete="off" className={`field mt-2 ${error ? "is-bad" : ""}`} aria-invalid={!!error} aria-describedby={error ? "link-n" : undefined} onChange={() => state && setState(null)} />
      <p id="link-n" role="alert" className={error ? "says says-bad mt-3" : ""}>{error && sheetSays(error, lang)}</p>
      <button className="btn mt-5" disabled={busy}>{busy ? t.sheetBusy : t.sheetOk}</button>
    </form>
  );
}
