// Bank account numbers and payment references carry check digits. A mistyped one is found before any money moves.

export const bareIban = (v: string) => v.toUpperCase().replace(/[^A-Z0-9]/g, "");
const LENGTH: Record<string, number> = { EE: 20, LV: 21, LT: 20, FI: 18, PL: 28, DE: 22, SE: 24, NL: 18, DK: 18, NO: 15, FR: 27, IT: 27, ES: 24, BE: 16, AT: 20, CZ: 24, SK: 24, IE: 22, GB: 22, CH: 21, LU: 20 };
const mod97 = (s: string) => { let r = 0; for (const c of s) r = Number(String(r) + (c >= "A" ? String(c.charCodeAt(0) - 55) : c)) % 97; return r; };

export function cleanIban(v: unknown): string | null {
  const s = bareIban(String(v ?? ""));
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s) || (LENGTH[s.slice(0, 2)] && s.length !== LENGTH[s.slice(0, 2)])) return null;
  return mod97(s.slice(4) + s.slice(0, 4)) === 1 ? s : null;
}
export const sayIban = (v: string) => bareIban(v).replace(/(.{4})(?=.)/g, "$1 ");
/** Every account number with right check digits in a text. */
export const ibansIn = (text: string) => [...new Set([...text.matchAll(/\b[A-Z]{2}\d{2}(?:[ \u00a0]?[A-Z0-9]{2,4}){3,8}\b/g)].flatMap((m) => { const s = bareIban(m[0]); for (let n = Math.min(s.length, 34); n >= 15; n--) { const c = cleanIban(s.slice(0, n)); if (c) return [c]; } return []; }))];

/** The Estonian way, weights 7, 3, 1 from the right. */
export const checkDigit731 = (digits: string) => (10 - ([...digits].reverse().reduce((n, d, i) => n + Number(d) * [7, 3, 1][i % 3], 0) % 10)) % 10;
export const makeReference = (n: number | string) => { const d = String(n).replace(/\D/g, "") || "0"; return `${d}${checkDigit731(d)}`; };
export function referenceOk(v: string): boolean {
  const s = v.toUpperCase().replace(/\s/g, "");
  if (/^RF\d{2}[A-Z0-9]{1,21}$/.test(s)) return mod97(s.slice(4) + s.slice(0, 4)) === 1;
  return /^\d{2,20}$/.test(s) && checkDigit731(s.slice(0, -1)) === Number(s.at(-1));
}
