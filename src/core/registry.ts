// Looks a company up in the public business registers of Estonia and Latvia. Both answer without a key.
// Only the name goes out, and only after a person presses the button.

import { plain } from "./places";

export type Firm = { country: "EE" | "LV"; name: string; code: string; address: string };
const str = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v).replace(/\s+/g, " ").trim().slice(0, 200) : "");
const LATVIA = "25e80bf3-f107-4ab4-89ef-251b5b9374e9"; // the open list of companies on data.gov.lv

const json = async (url: string, get: typeof fetch) => {
  const res = await get(url, { signal: AbortSignal.timeout(8000), cache: "no-store", redirect: "error" });
  if (!res.ok) throw new Error(String(res.status));
  return res.json();
};

export function fromEstonia(body: unknown): Firm[] {
  const rows = (body as { data?: Record<string, unknown>[] })?.data;
  return (Array.isArray(rows) ? rows : []).filter((r) => r.status !== "K").map((r) => ({ country: "EE" as const, name: str(r.name), code: str(r.reg_code), address: [str(r.legal_address), str(r.zip_code)].filter(Boolean).join(", ") })).filter((f) => f.name && f.code);
}
export function fromLatvia(body: unknown): Firm[] {
  const rows = (body as { result?: { records?: Record<string, unknown>[] } })?.result?.records;
  return (Array.isArray(rows) ? rows : []).filter((r) => !str(r.closed) && !str(r.terminated)).map((r) => ({ country: "LV" as const, name: str(r.name), code: str(r.regcode), address: str(r.address) })).filter((f) => f.name && f.code);
}

/** The legal form only gets in the way of the search: "Näidis OÜ" and "OÜ Näidis" are one company. */
export const searchName = (name: string) => name.replace(/(^|[\s,"'«»“”„(])(oü|osaühing|as|aktsiaselts|sia|uab|ab|gmbh|oy|sp\.?\s*z\s*o\.?\s*o\.?|ооо|ltd|llc|mtü|fie|tüh|uü|ik|zs)\.?(?=$|[\s,"'«»“”„)])/giu, "$1").replace(/["'«»“”„(),]/g, " ").replace(/\s+/g, " ").trim();

/** null: neither register answered. */
export async function lookUpFirm(name: string, get: typeof fetch = fetch): Promise<Firm[] | null> {
  const q = encodeURIComponent(searchName(name).slice(0, 80));
  if (q.length < 2) return [];
  const [ee, lv] = await Promise.allSettled([
    json(`https://ariregister.rik.ee/est/api/autocomplete?q=${q}`, get).then(fromEstonia),
    json(`https://data.gov.lv/dati/lv/api/3/action/datastore_search?resource_id=${LATVIA}&limit=10&q=${q}`, get).then(fromLatvia),
  ]);
  if (ee.status === "rejected" && lv.status === "rejected") return null;
  const all = [ee, lv].flatMap((r) => (r.status === "fulfilled" ? r.value : [])), want = plain(name);
  // Exactly this name first, then names that begin the same.
  const rank = (f: Firm) => (plain(f.name) === want ? 0 : plain(searchName(f.name)) === plain(searchName(name)) ? 1 : plain(f.name).startsWith(plain(searchName(name))) ? 2 : 3);
  return all.sort((a, b) => rank(a) - rank(b)).slice(0, 6);
}
