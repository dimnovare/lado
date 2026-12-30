"use client";

import { useState, useTransition } from "react";
import { fetchAgain, type SheetState } from "@/app/actions";
import { LANGS, type Lang } from "@/text";
import { Icon } from "./icons";
import { sheetSays } from "./sheet-says";

export function FetchAgain({ id, lang, small }: { id: number; lang: Lang; small?: boolean }) {
  const t = LANGS[lang].way, [state, setState] = useState<SheetState>(null), [busy, start] = useTransition();
  return (
    <>
      <button type="button" disabled={busy} className={small ? "btn btn-quiet btn-small" : "btn"} onClick={() => start(async () => setState(await fetchAgain(id)))}><Icon name="repeat" size={20} />{busy ? t.fetching : t.fetch}</button>
      <p role="status" className={state ? `says basis-full ${small ? "" : "mt-4"} ${"error" in state ? "says-bad" : ""}` : ""}>{state && ("error" in state ? sheetSays(state.error, lang) : t.fetched(state.counts.added, state.counts.known, state.counts.changed))}</p>
    </>
  );
}
