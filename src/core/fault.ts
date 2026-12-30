// What may be written down about a fault: its kind and its place, never what somebody typed.

/** The first line, without the values a database repeats, addresses, quoted words and long numbers. */
export function plainFault(err: unknown): string {
  const e = err as { name?: unknown; message?: unknown; code?: unknown; cause?: { code?: unknown } } | null, code = [e?.code, e?.cause?.code].find((c): c is string => typeof c === "string" && /^[A-Z0-9_]{4,40}$/.test(c));
  const said = (typeof e?.message === "string" ? e.message : typeof err === "string" ? err : "").split("\n")[0].replace(/^(Failed query)\b.*/i, "$1").replace(/[^\s<>"']+@[^\s<>"']+/g, "…").replace(/"[^"]*"|'[^']*'|`[^`]*`|\([^)]*\)/g, "…").replace(/\d{3,}/g, "…").slice(0, 160).trim();
  return [typeof e?.name === "string" ? e.name.slice(0, 40) : "Error", code, said].filter(Boolean).join(": ");
}
