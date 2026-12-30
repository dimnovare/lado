"use client";

import { useState, useTransition } from "react";

/** Something that cannot be taken back asks once more, in the same place. */
export function Sure({ label, sure, yes, no, small, go }: { label: string; sure: string; yes: string; no: string; small?: boolean; go: () => Promise<void> }) {
  const [asking, setAsking] = useState(false), [busy, start] = useTransition();
  if (!asking) return <button type="button" className={small ? "btn btn-quiet btn-small" : "link link-tall"} onClick={() => setAsking(true)}>{label}</button>;
  return (
    <div role="group" aria-label={label} className="says says-bad basis-full flex-wrap gap-y-2">
      <span className="flex-1 basis-[260px]">{sure}</span>
      <button type="button" autoFocus className="btn btn-small bg-bad-ink!" disabled={busy} onClick={() => start(go)}>{yes}</button>
      <button type="button" className="link link-tall text-bad-ink!" disabled={busy} onClick={() => setAsking(false)}>{no}</button>
    </div>
  );
}
