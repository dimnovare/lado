// What the registers want to know about every company in a load. Asked once per company, not once per load.

import type { Cell } from "./clean";
import { cleanText } from "./clean";
import type { LoadValues } from "./fields";
import { dictionary } from "./match";
import { plain } from "./places";
import type { Register } from "./registers";

export const CARD_KEYS = ["code", "address", "contact", "phone", "email"] as const;
export type CardKey = (typeof CARD_KEYS)[number];
export type Card = Record<CardKey, string | null>;
export const isCardKey = (k: unknown): k is CardKey => CARD_KEYS.includes(k as CardKey);
export const emptyCard = (): Card => ({ code: null, address: null, contact: null, phone: null, email: null });

/** PISTRIK leaves contacts to the company. Annex VII (KOTKAS, DIWASS) and the Latvian note want all of it. */
export const CARD_NEEDS: Record<Register, CardKey[]> = { PISTRIK: ["code", "address"], KOTKAS: [...CARD_KEYS], APUS: [...CARD_KEYS], DIWASS: [...CARD_KEYS], PAKIS: ["code"] };

export const PARTY_FIELDS = ["sender", "receiver", "carrier"] as const;
export const partyKey = (name: string) => plain(name);

export function cleanCard(key: CardKey, v: Cell): string | null {
  const s = cleanText(v);
  if (!s) return null;
  // Codes differ by country: 8 digits in Estonia, 11 in Latvia, 9 in Lithuania, 10 in Poland.
  if (key === "code") { const c = s.toUpperCase().replace(/[\s.\-]/g, ""); return /^[A-Z]{0,3}\d{5,14}$/.test(c) ? c : null; }
  if (key === "phone") { const p = s.replace(/[()\-./]/g, " ").replace(/\s+/g, " ").trim(); return /^\+?[\d ]{5,29}$/.test(p) ? p : null; }
  if (key === "email") return /^[^\s@;,]+@[^\s@;,]+\.[^\s@;,]{2,}$/.test(s) ? s : null;
  return s;
}

export type Cards = Map<string, Card>;
export type Lack = { name: string; keys: CardKey[] };

/** Companies in this load the register does not know enough about yet. */
export function cardsMissing(r: Register, l: LoadValues, cards: Cards): Lack[] {
  const out = new Map<string, Lack>();
  for (const f of PARTY_FIELDS) {
    const name = l[f];
    if (!name) continue;
    const card = cards.get(partyKey(name)), keys = CARD_NEEDS[r].filter((k) => !card?.[k]);
    if (keys.length) out.set(partyKey(name), { name, keys });
  }
  return [...out.values()];
}

export type ListKey = "name" | CardKey;
export const LIST_KEYS = ["name", ...CARD_KEYS] as const;
export const COMPANY_LIST = dictionary<ListKey>({
  name: ["name", "company", "company name", "client", "customer", "partner", "название", "компания", "клиент", "контрагент", "наименование", "nimi", "ettevõte", "firma", "klient", "nosaukums", "uzņēmums", "nazwa"],
  code: ["registry code", "registration number", "reg no", "reg nr", "reg code", "registration no", "company code", "регистрационный код", "рег код", "регистрационный номер", "рег номер", "registrikood", "reg kood", "reģistrācijas numurs", "reģ nr", "įmonės kodas", "nip", "krs"],
  address: ["address", "legal address", "адрес", "юридический адрес", "aadress", "juriidiline aadress", "adrese", "juridiskā adrese", "adresas", "adres"],
  contact: ["contact", "contact person", "responsible person", "контакт", "контактное лицо", "ответственное лицо", "kontakt", "kontaktisik", "vastutav isik", "kontaktpersona", "osoba kontaktowa"],
  phone: ["phone", "telephone", "tel", "mobile", "телефон", "тел", "telefon", "mobiil", "tālrunis", "telefons"],
  email: ["e mail", "email", "mail", "почта", "эл почта", "электронная почта", "e post", "epost", "e pasts", "epasts"],
});
