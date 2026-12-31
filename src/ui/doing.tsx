"use client";

import { useTransition } from "react";

/** A button for one thing on the server. It shows at once that it was pressed. */
export function Doing({ go, className = "btn", children, ...rest }: { go: () => Promise<unknown>; className?: string; children: React.ReactNode } & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "type">) {
  const [busy, start] = useTransition();
  return <button type="button" {...rest} className={className} disabled={busy} data-busy={busy || undefined} onClick={() => start(async () => { await go(); })}>{children}</button>;
}
