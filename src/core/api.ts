// The door for other programs: what they may send, and what they get. Reads like the main table, in plain JSON.

import { CARD_KEYS, partyKey, PARTY_FIELDS, type Cards } from "./cards";
import { missingFor, stepFor, type Standing } from "./check";
import { clean } from "./clean";
import { emptyLoad, FIELD_KEYS, isField, isWeight, KIND, type LoadValues } from "./fields";
import { REGISTERS } from "./registers";

export const MAX_LOADS = 500;
export const MAX_BODY = 1024 * 1024;
export type Fault = { load: number; field: string | null; says: string };

/** All or nothing: one value that cannot be read, and nothing is taken. load counts from 0. */
export function takeLoads(body: unknown): { loads: LoadValues[] } | { faults: Fault[] } {
  const list = Array.isArray(body) ? body : body && typeof body === "object" ? (body as { loads?: unknown }).loads : null;
  if (!Array.isArray(list) || !list.length || list.length > MAX_LOADS) return { faults: [{ load: 0, field: null, says: `send {"loads": [...]} with 1 to ${MAX_LOADS} loads` }] };
  const faults: Fault[] = [], loads: LoadValues[] = [];
  list.forEach((raw, load) => {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return void faults.push({ load, field: null, says: "a load is an object with fields" });
    const out = emptyLoad() as Record<string, string | number | null>;
    for (const [field, v] of Object.entries(raw)) {
      if (!isField(field)) { faults.push({ load, field: field.slice(0, 60), says: "no such field" }); continue; }
      if (v === null) continue;
      const good = isWeight(field) ? typeof v === "number" : typeof v === "string" || typeof v === "number";
      out[field] = good ? clean(field, v as string | number, isWeight(field) ? "kg" : null) : null;
      if (out[field] === null) faults.push({ load, field, says: isWeight(field) ? "a number in kilograms, more than 0" : { date: "a date, for example 2027-01-12", country: "two letters, for example EE", code: "six digits, for example 150101", text: "a text that is not empty", plate: "a text that is not empty", kg: "" }[KIND[field]] });
    }
    if (FIELD_KEYS.every((f) => out[f] === null)) faults.push({ load, field: null, says: "nothing is filled in" });
    loads.push(out as LoadValues);
  });
  return faults.length ? { faults: faults.slice(0, 50) } : { loads };
}

export const giveLoad = (l: Standing & { id: number }, cards: Cards) => ({
  id: l.id,
  ...Object.fromEntries(FIELD_KEYS.map((f) => [f, l[f]])),
  companies: Object.fromEntries(PARTY_FIELDS.map((f) => { const name = l[f], card = name ? cards.get(partyKey(name)) : undefined; return [f, name && { name, ...Object.fromEntries(CARD_KEYS.map((k) => [k, card?.[k] ?? null])) }]; })),
  registers: Object.fromEntries(l.registers.map((r) => [r, { step: stepFor(r, l), number: l.records[r] ?? null, missing: l.records[r] ? [] : [...missingFor(r, l, l.confirmed), ...(l.lacks[r] ?? []).flatMap((x) => x.keys.map((k) => `${PARTY_FIELDS.find((f) => l[f] && partyKey(l[f]) === partyKey(x.name))}.${k}`))] }])),
});

/** The same description for a machine. */
export function openapi() {
  const text = (example: string) => ({ type: ["string", "null"], examples: [example] });
  const weight = (description: string) => ({ type: ["number", "null"], exclusiveMinimum: 0, description });
  const fields = { date: { type: ["string", "null"], format: "date" }, ref: text("5101"), sender: text("Näidis OÜ"), fromPlace: text("Tartu"), fromCountry: { ...text("EE"), pattern: "^[A-Z]{2}$" }, receiver: text("Paraugs SIA"), toPlace: text("Rīga"), toCountry: { ...text("LV"), pattern: "^[A-Z]{2}$" }, material: text("Cardboard"), wasteCode: { ...text("150101"), pattern: "^\\d{6}\\*?$" }, kg: { type: ["number", "null"], exclusiveMinimum: 0, description: "Net weight in kilograms. Left out, it is gross less tare" }, gross: weight("The full truck on the scales, in kilograms"), tare: weight("The empty truck on the scales, in kilograms"), ticket: text("W-0117"), carrier: text("Näidis Veod OÜ"), truck: text("412 BKT"), trailer: text("318 YTR") };
  const json = (schema: object) => ({ content: { "application/json": { schema } } }), ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
  const says = (description: string) => ({ description, ...json(ref("Problem")) }), number = { type: "integer" };
  return {
    openapi: "3.1.0",
    info: { title: "LADO", version: "1", description: "Give loads to LADO, take them for a register, write back the number the register gave." },
    servers: [{ url: "/api/v1" }],
    security: [{ key: [] }],
    paths: {
      "/loads": {
        post: { operationId: "giveLoads", summary: "Give loads", description: "Needs a key that may add loads. All or nothing.", requestBody: { required: true, ...json({ type: "object", required: ["loads"], properties: { loads: { type: "array", minItems: 1, maxItems: MAX_LOADS, items: ref("Load") } } }) }, responses: { 200: { description: "Taken", ...json({ type: "object", required: ["added", "known", "changed", "ids"], properties: { added: number, known: number, changed: number, ids: { type: "array", items: number, description: "The new loads, in the order they were sent" } } }) }, 400: says("Not JSON, or too big"), 401: says("Wrong key"), 422: { description: "A value cannot be read; nothing was saved", ...json({ type: "object", properties: { error: { type: "string" }, faults: { type: "array", items: { type: "object", properties: { load: number, field: { type: ["string", "null"] }, says: { type: "string" } } } } } }) } } },
        get: { operationId: "takeLoads", summary: "Take loads", description: "Needs a key that may take loads. Newest first.", parameters: [{ name: "register", in: "query", schema: { enum: [...REGISTERS] } }, { name: "step", in: "query", description: "Only together with register", schema: { enum: ["waits", "ready", "sent"] } }], responses: { 200: { description: "Loads", ...json({ type: "object", required: ["loads"], properties: { loads: { type: "array", items: ref("LoadOut") } } }) }, 401: says("Wrong key"), 404: says("No such register or step") } },
      },
      "/files": {
        post: { operationId: "giveFile", summary: "Give a file", description: "Needs a key that may add loads. The body is the file itself: Excel, CSV, PDF, a photo or a saved e-mail, up to 4 MB. A table that a person has explained in LADO before goes straight into the main table, a new one waits for a person. A paper goes to its load.", parameters: [{ name: "X-File-Name", in: "header", required: true, description: "The name of the file, percent-encoded", schema: { type: "string" } }], requestBody: { required: true, content: { "application/octet-stream": { schema: { type: "string", format: "binary" } } } }, responses: { 200: { description: "What the file was and what happened to it", ...json({ type: "object", properties: { files: { type: "array", items: { type: "object", properties: { name: { type: "string" }, what: { enum: ["table", "paper", "no"] }, state: { enum: ["done", "waits", "again", "refused"] }, added: number, known: number, changed: number, load: { type: ["integer", "null"] }, why: { type: "string" } } } } } }) }, 400: says("No name, nothing inside, or too big"), 401: says("Wrong key"), 422: says("LADO cannot use this file") } },
      },
      "/loads/{id}/records/{register}": {
        put: { operationId: "writeNumber", summary: "Write back a number", parameters: [{ name: "id", in: "path", required: true, schema: number }, { name: "register", in: "path", required: true, schema: { enum: [...REGISTERS] } }], requestBody: { required: true, ...json({ type: "object", required: ["number"], properties: { number: { type: "string", minLength: 1, maxLength: 60 } } }) }, responses: { 200: { description: "Written", ...json({ type: "object", properties: { id: number, register: { type: "string" }, number: { type: "string" } } }) }, 400: says("Not JSON"), 401: says("Wrong key"), 404: says("No such load or register"), 422: says("The number is missing") } },
      },
    },
    components: {
      securitySchemes: { key: { type: "http", scheme: "bearer", description: "A key made in LADO: Settings, Keys for programs" } },
      schemas: {
        Load: { type: "object", additionalProperties: false, minProperties: 1, properties: fields },
        Company: { type: ["object", "null"], properties: Object.fromEntries(["name", ...CARD_KEYS].map((k) => [k, { type: ["string", "null"] }])) },
        LoadOut: { type: "object", properties: { id: number, ...fields, companies: { type: "object", properties: Object.fromEntries(PARTY_FIELDS.map((f) => [f, ref("Company")])) }, registers: { type: "object", description: "Only the registers that need this load", additionalProperties: { type: "object", properties: { step: { enum: ["waits", "ready", "sent"] }, number: { type: ["string", "null"] }, missing: { type: "array", items: { type: "string" } } } } } } },
        Problem: { type: "object", properties: { error: { type: "string" } } },
      },
    },
  };
}
