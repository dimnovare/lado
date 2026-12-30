import { CARD_NEEDS, partyKey, PARTY_FIELDS, type Cards } from "@/core/cards";
import { FIELD_KEYS, type FieldKey } from "@/core/fields";
import { NEEDS, type Register } from "@/core/registers";
import type { Load } from "@/db/work";
import type { Lang, Text } from "@/text";
import { show } from "./show";

export const GROUPS = ["load", "sender", "receiver", "carrier"] as const;
export type Group = (typeof GROUPS)[number];
/** label stands alone, for example in a column heading; short is enough under the name of its group. */
export type Value = { key: string; label: string; short: string; group: Group; value: string; number?: number };
const GROUP: Record<FieldKey, Group> = { date: "load", ref: "load", material: "load", wasteCode: "load", kg: "load", gross: "load", tare: "load", ticket: "load", sender: "sender", fromPlace: "sender", fromCountry: "sender", receiver: "receiver", toPlace: "receiver", toCountry: "receiver", carrier: "carrier", truck: "carrier", trailer: "carrier" };

/** What goes into the register, in the unit the register uses, each company followed by what is known about it. KOTKAS and DIWASS count in tonnes. */
export function valuesFor(r: Register, l: Load, cards: Cards, t: Text, lang: Lang, everything = false): Value[] {
  const tonnes = r === "KOTKAS" || r === "DIWASS";
  const extra: FieldKey[] = ["ref", "fromCountry", "toCountry", "trailer"];
  return FIELD_KEYS.filter((f) => NEEDS[r].includes(f) || (extra.includes(f) && (everything || l[f] !== null))).flatMap((f): Value[] => {
    const group = GROUP[f], party = PARTY_FIELDS.find((p) => p === f), name = party && l[party];
    const short = party ? t.cardName : f === "fromPlace" || f === "toPlace" ? t.load.place : f === "fromCountry" || f === "toCountry" ? t.load.country : f === "kg" && tonnes ? t.load.tonnes : t.field[f];
    const own: Value = f === "kg"
      ? { key: f, group, short, label: tonnes ? t.load.tonnes : t.field.kg, value: l.kg === null ? "" : String(tonnes ? l.kg / 1000 : l.kg), number: l.kg === null ? undefined : tonnes ? l.kg / 1000 : l.kg }
      : { key: f, group, short, label: t.field[f], value: show(f, l[f], lang) };
    if (!party || (!name && !everything)) return [own];
    const card = name ? cards.get(partyKey(name)) : undefined;
    return [own, ...CARD_NEEDS[r].map((k) => ({ key: `${f}.${k}`, group, short: t.card[k], label: t.load.of(t.field[f], t.card[k]), value: card?.[k] ?? "" }))];
  });
}
