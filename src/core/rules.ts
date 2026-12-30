// A company's own rules: "when the material is LDPE film, the waste code is 15 01 02". They fill empty places only, and never a date, a weight or a truck.

import type { FieldKey, LoadValues } from "./fields";
import { plain } from "./places";

export const RULE_IF: FieldKey[] = ["material", "sender", "fromPlace", "receiver", "toPlace", "wasteCode", "carrier", "truck"];
export const RULE_THEN: FieldKey[] = ["wasteCode", "material", "sender", "fromPlace", "fromCountry", "receiver", "toPlace", "toCountry", "carrier", "trailer"];
export type Rule = { id: number; field: FieldKey; value: string; thenField: FieldKey; thenValue: string };

/** Which field an answer usually follows from. Only these are offered as a rule beside a question. */
const FOLLOWS: Partial<Record<FieldKey, FieldKey>> = { wasteCode: "material", material: "wasteCode", sender: "fromPlace", fromPlace: "sender", receiver: "toPlace", toPlace: "receiver", carrier: "truck", trailer: "truck" };
export function offer(field: FieldKey, l: LoadValues): { field: FieldKey; value: string } | null {
  const by = FOLLOWS[field], value = by && l[by];
  return by && value ? { field: by, value: String(value) } : null;
}

export const fits = (r: Pick<Rule, "field" | "value">, l: LoadValues) => l[r.field] !== null && plain(String(l[r.field])) === plain(r.value);
/** What the rules add to a load. One rule may open the way for the next. closed: fields a person emptied on purpose. */
export function apply(rules: Rule[], l: LoadValues, closed: string[] = []): { rule: Rule; field: FieldKey; value: string }[] {
  const now = { ...l } as Record<FieldKey, string | number | null>, out: { rule: Rule; field: FieldKey; value: string }[] = [];
  for (let again = true; again; ) {
    again = false;
    for (const rule of rules) {
      if (now[rule.thenField] !== null || closed.includes(rule.thenField) || !fits(rule, now as LoadValues)) continue;
      now[rule.thenField] = rule.thenValue; out.push({ rule, field: rule.thenField, value: rule.thenValue }); again = true;
    }
  }
  return out;
}
