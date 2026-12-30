// What may be written down about a fault: its kind and its place, never what somebody typed.

const MAX = 2000;
/** The first line, without the values a database repeats, addresses, quoted words and long numbers. */
export function plainFault(err: unknown): string {
  const e = err as { name?: unknown; message?: unknown; code?: unknown; cause?: { code?: unknown } } | null, code = [e?.code, e?.cause?.code].find((c): c is string => typeof c === "string" && /^[A-Z0-9_]{4,40}$/.test(c));
  const line = (typeof e?.message === "string" ? e.message : typeof err === "string" ? err : "").split("\n", 1)[0];
  // A very long line is cut. What was open at the cut is closed, so that a value cut in half is still taken out.
  const said = (line.length > MAX ? `${line.slice(0, MAX)}'"\`)` : line).replace(/^(Failed query)\b.*/i, "$1").replace(/[^\s<>"']+@[^\s<>"']+/g, "…").replace(/"[^"]*"|'[^']*'|`[^`]*`|\([^)]*\)/g, "…").replace(/\d{3,}/g, "…").slice(0, 160).trim();
  return [typeof e?.name === "string" ? e.name.slice(0, 40) : "Error", code, said].filter(Boolean).join(": ");
}
