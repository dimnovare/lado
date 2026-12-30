// Money is counted in cents, amounts in thousandths and prices in ten-thousandths of a euro. Whole numbers only, so nothing is lost by adding up.

export const half = (x: number) => Math.sign(x) * Math.round(Math.abs(x) + 1e-9);
/** "1 234,56", "1.234,56", "1,234.56", "€ 95", "-12.5" as a whole number of the smallest unit; digits says how many decimals are kept. */
export function cleanNumber(v: unknown, digits: number): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? half(v * 10 ** digits) : null;
  if (typeof v !== "string") return null;
  let s = v.replace(/[\s\u00a0\u202f'’]|€|eur|kg|t$/gi, "").replace(/^\((.*)\)$/, "-$1").replace(/^−/, "-").replace(/^(.*)-$/, "-$1");
  const comma = s.lastIndexOf(","), dot = s.lastIndexOf(".");
  if (comma >= 0 && dot >= 0) s = comma > dot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  else if (comma >= 0) s = (s.match(/,/g)!.length > 1 ? s.replace(/,/g, "") : s.replace(",", "."));
  else if ((s.match(/\./g)?.length ?? 0) > 1) s = s.replace(/\./g, "");
  if (!/^[+-]?\d{1,12}(\.\d+)?$/.test(s)) return null;
  const n = half(Number(s) * 10 ** digits);
  return Math.abs(n) <= 2_000_000_000 ? n : null;
}
export const cleanMoney = (v: unknown) => cleanNumber(v, 2);
export const cleanAmount = (v: unknown) => cleanNumber(v, 3);
export const cleanPrice = (v: unknown) => cleanNumber(v, 4);

/** Amount in thousandths times price in ten-thousandths, in cents. */
export const times = (qty: number, price: number) => half((qty * price) / 100_000);
export const taxOf = (net: number, rate: number) => half((net * rate) / 100);

const plainNumber = (n: number, digits: number, least: number) => { const s = (Math.abs(n) / 10 ** digits).toFixed(digits); const [a, b = ""] = s.split("."); const kept = b.replace(/0+$/, "").padEnd(least, "0"); return `${n < 0 ? "-" : ""}${a}${kept ? `.${kept}` : ""}`; };
/** For files: a point, no spaces. */
export const fileMoney = (cents: number) => plainNumber(cents, 2, 2);
export const fileAmount = (milli: number) => plainNumber(milli, 3, 0);
export const filePrice = (e4: number) => plainNumber(e4, 4, 2);

const spaced = (s: string, comma: string) => { const minus = s.startsWith("-"), [a, b] = s.replace("-", "").split("."); return `${minus ? "\u2212" : ""}${a.replace(/\B(?=(\d{3})+$)/g, "\u00a0")}${b ? comma + b : ""}`; };
/** For people: 1 234,56 in Russian, 1 234.56 in English. */
export const sayMoney = (cents: number, lang: string, currency = "EUR") => `${spaced(fileMoney(cents), lang === "en" ? "." : ",")}\u00a0${currency === "EUR" ? "€" : currency}`;
export const sayAmount = (milli: number, lang: string) => spaced(fileAmount(milli), lang === "en" ? "." : ",");
export const sayPrice = (e4: number, lang: string) => spaced(filePrice(e4), lang === "en" ? "." : ",");
/** What a person typed before, without spaces, to be typed over. */
export const typedMoney = (cents: number | null) => (cents === null ? "" : fileMoney(cents));
