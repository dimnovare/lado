// Everything the app does with the main table. Every function takes the company and touches only its rows.

import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { cardsMissing, CARD_KEYS, cleanCard, COMPANY_LIST, emptyCard, partyKey, PARTY_FIELDS, type Card, type CardKey, type Cards, type Lack, type ListKey } from "@/core/cards";
import { clean, isTotal, unitIn, type Cell, type Unit } from "@/core/clean";
import { byScales, openIn, suggest, type Question, type Standing, type Suggestion } from "@/core/check";
import { emptyLoad, FIELD_KEYS, isWeight, type FieldKey, type LoadValues } from "@/core/fields";
import { cleanExtra, type Extra } from "@/core/forms";
import { headingKey, matchColumns, signature, type Match, type Table } from "@/core/match";
import { countryOfPlace, plain } from "@/core/places";
import { registersFor, REGISTERS, type How, type Register } from "@/core/registers";
import { apply, type Rule } from "@/core/rules";
import type { Db } from "./open";
import { changes, companies, imports, loads, memory, outlets, parties, records, rules, sources, type By, type Same } from "./schema";

export type Load = typeof loads.$inferSelect & Standing;
type Values = Partial<LoadValues>;

export const listCompanies = (db: Db) => db.select().from(companies).orderBy(companies.id);

/** A company with its own empty table. */
export const addCompany = async (db: Db, name: string, country: string): Promise<number> => (await db.insert(companies).values({ name, country }).returning({ id: companies.id }))[0].id;

/** Newest first; loads without a date come first, because they need attention. Planned ones only when they are asked for: they are in no table, no report and no register. */
export async function listLoads(db: Db, companyId: number, planned = false): Promise<Load[]> {
  const [rows, numbers, cards, out] = await Promise.all([
    db.select().from(loads).where(and(eq(loads.companyId, companyId), planned ? undefined : eq(loads.planned, false))).orderBy(sql`${loads.date} desc nulls first`, desc(loads.id)),
    db.select().from(records).where(eq(records.companyId, companyId)),
    listCards(db, companyId),
    listOutlets(db, companyId),
  ]);
  const byLoad = new Map<number, Load["records"]>();
  for (const r of numbers) byLoad.set(r.loadId, { ...byLoad.get(r.loadId), [r.register]: r.number });
  return rows.map((r) => {
    const mine = byLoad.get(r.id) ?? {}, registers = r.planned ? [] : registersFor(r).filter((x) => out[x].how !== "off" || mine[x]);
    const lacks: Load["lacks"] = {};
    for (const x of registers) { const l = mine[x] ? [] : cardsMissing(x, r, cards); if (l.length) lacks[x] = l; }
    return { ...r, records: mine, registers, lacks };
  });
}

/** A planned load whose weight is known has been loaded. */
export const loadedNow = (db: Db, companyId: number) => db.update(loads).set({ planned: false }).where(and(eq(loads.companyId, companyId), eq(loads.planned, true), sql`${loads.kg} is not null`));

/* ---------- companies in the loads ---------- */

/** Only what stands on the card. Bank accounts and what the books learned stay behind, because cards go to people who may not see money. */
const cardOf = (p: typeof parties.$inferSelect) => Object.fromEntries(CARD_KEYS.map((k) => [k, p[k]])) as Card;
export async function listCards(db: Db, companyId: number): Promise<Cards> {
  return new Map((await db.select().from(parties).where(eq(parties.companyId, companyId))).map((p) => [p.key, cardOf(p)]));
}

export type Party = { key: string; name: string; card: Card; loads: number; lacks: CardKey[] };

/** Every company that stands in a load or has a card. Those that hold up the most loads come first. */
export async function listParties(db: Db, companyId: number, all: Load[]): Promise<Party[]> {
  const rows = await db.select().from(parties).where(eq(parties.companyId, companyId));
  const out = new Map<string, Party>(rows.map((p) => [p.key, { key: p.key, name: p.name, card: cardOf(p), loads: 0, lacks: [] }]));
  for (const l of all) {
    for (const key of new Set(PARTY_FIELDS.flatMap((f) => (l[f] ? [partyKey(l[f])] : [])))) {
      const name = PARTY_FIELDS.map((f) => l[f]).find((n) => n && partyKey(n) === key)!;
      const p = out.get(key) ?? { key, name, card: emptyCard(), loads: 0, lacks: [] };
      p.loads++;
      for (const lack of Object.values(l.lacks).flat()) if (partyKey(lack.name) === key) p.lacks = CARD_KEYS.filter((k) => p.lacks.includes(k) || lack.keys.includes(k));
      out.set(key, p);
    }
  }
  return [...out.values()].sort((a, b) => Number(b.lacks.length > 0) - Number(a.lacks.length > 0) || b.loads - a.loads || a.name.localeCompare(b.name));
}

/** Saves what a person typed about a company. Returns what could not be understood; then nothing is saved. */
export async function saveCard(db: Db, companyId: number, name: string, typed: Partial<Record<CardKey, string>>): Promise<CardKey[]> {
  const key = partyKey(name), set: Partial<Card> = {}, bad: CardKey[] = [];
  if (!key) return ["code"];
  for (const k of CARD_KEYS) {
    if (typed[k] === undefined) continue;
    set[k] = cleanCard(k, typed[k]);
    if (set[k] === null && typed[k].trim()) bad.push(k);
  }
  if (!bad.length && Object.keys(set).length) await db.insert(parties).values({ companyId, key, name: name.trim().slice(0, 200), ...set }).onConflictDoUpdate({ target: [parties.companyId, parties.key], set });
  return bad;
}

/* ---------- registers ---------- */

export type Outlet = { how: How; done: string[]; recovery: Record<string, string> };
export async function listOutlets(db: Db, companyId: number): Promise<Record<Register, Outlet>> {
  const rows = await db.select().from(outlets).where(eq(outlets.companyId, companyId));
  return Object.fromEntries(REGISTERS.map((r) => { const o = rows.find((x) => x.register === r); return [r, { how: o?.how ?? "hand", done: o?.done ?? [], recovery: o?.recovery ?? {} }]; })) as Record<Register, Outlet>;
}
export const saveOutlet = (db: Db, companyId: number, register: Register, set: Partial<Outlet>) =>
  db.insert(outlets).values({ companyId, register, ...set }).onConflictDoUpdate({ target: [outlets.companyId, outlets.register], set });

const recall = async (db: Db, companyId: number, kind: "heading" | "place") =>
  Object.fromEntries((await db.select().from(memory).where(and(eq(memory.companyId, companyId), eq(memory.kind, kind)))).map((m) => [m.key, m.value]));

async function remember(db: Pick<Db, "insert">, companyId: number, kind: "heading" | "place", pairs: Record<string, string>) {
  const values = Object.entries(pairs).filter(([k]) => k).map(([key, value]) => ({ companyId, kind, key, value }));
  if (values.length) await db.insert(memory).values(values).onConflictDoUpdate({ target: [memory.companyId, memory.kind, memory.key], set: { value: sql`excluded.value` } });
}

/* ---------- ways in ---------- */

export type Source = typeof sources.$inferSelect;
export const listSources = (db: Db, companyId: number) => db.select().from(sources).where(eq(sources.companyId, companyId)).orderBy(sql`${sources.lastAt} desc nulls last`, desc(sources.id));
export const getSource = async (db: Db, companyId: number, id: number): Promise<Source | null> =>
  (await db.select().from(sources).where(and(eq(sources.id, id), eq(sources.companyId, companyId))))[0] ?? null;

/** Values that stand for every row, in the form the main table keeps. The keys that could not be understood come back as bad. */
export function cleanSame(typed: Partial<Record<string, string>>): { same: Same; bad: FieldKey[] } {
  const same: Same = {}, bad: FieldKey[] = [];
  for (const f of FIELD_KEYS) {
    const said = typed[f]?.trim();
    if (!said) continue;
    const v = clean(f, said, isWeight(f) ? "kg" : null);
    if (v === null) bad.push(f); else same[f] = String(v);
  }
  return { same, bad };
}

export async function saveSource(db: Db, companyId: number, id: number, set: { name?: string; same?: Same; unit?: "kg" | "t" | null; newer?: boolean; columns?: Record<string, string> }) {
  await db.update(sources).set(set).where(and(eq(sources.id, id), eq(sources.companyId, companyId)));
}
/** The loads stay in the table; only the way in is forgotten. */
export const removeSource = (db: Db, companyId: number, id: number) => db.delete(sources).where(and(eq(sources.id, id), eq(sources.companyId, companyId)));

export type Origin = { kind?: "file" | "paste" | "sheet"; url?: string | null; what?: "loads" | "companies" };

export async function startImport(db: Db, companyId: number, fileName: string, table: Table, { kind = "file", url = null, what = "loads" }: Origin = {}): Promise<number> {
  const base = { companyId, what, kind, url, fileName: fileName.slice(0, 200), headers: table.headers, rows: table.rows };
  if (what === "companies") {
    const [row] = await db.insert(imports).values({ ...base, matches: COMPANY_LIST.matchColumns(table) as unknown as Match[] }).returning({ id: imports.id });
    return row.id;
  }
  // The same sheet, or a file with the same headings, is a way in that has been explained before.
  const same = signature(table.headers);
  const known = (await listSources(db, companyId)).find((s) => (kind === "sheet" ? s.kind === "sheet" && s.url === url : (s.kind === "file" || s.kind === "paste") && s.signature === same));
  const matches = matchColumns(table, { ...(await recall(db, companyId, "heading")), ...known?.columns });
  const [row] = await db.insert(imports).values({ ...base, matches, sourceId: known?.id ?? null }).returning({ id: imports.id });
  return row.id;
}

export const getImport = async (db: Db, companyId: number, id: number) =>
  (await db.select().from(imports).where(and(eq(imports.id, id), eq(imports.companyId, companyId))))[0] ?? null;

/** One row of a file in the words of the main table. same and unit fill what the file does not say. */
export function readRow(headers: string[], row: Cell[], fields: (FieldKey | null)[], places: Record<string, string>, same: Same = {}, unit: Unit = null): LoadValues {
  const v = emptyLoad() as Record<FieldKey, string | number | null>;
  fields.forEach((f, i) => { if (f) v[f] = clean(f, row[i], unitIn(headers[i]) ?? unit); });
  if (FIELD_KEYS.some((f) => v[f] !== null)) for (const f of FIELD_KEYS) if (!fields.includes(f) && same[f]) v[f] = isWeight(f) ? Number(same[f]) : same[f]!;
  return complete(v as LoadValues, places);
}
/** What follows from the rest: the country of a known town, and the weight of the waste from the full and the empty truck. */
const complete = (v: LoadValues, places: Record<string, string>): LoadValues => {
  const country = (place: string | null) => (place ? (places[plain(place)] ?? countryOfPlace(place)) : null);
  return { ...v, kg: v.kg ?? byScales(v), fromCountry: v.fromCountry ?? country(v.fromPlace), toCountry: v.toCountry ?? country(v.toPlace) };
};

const near = (a: unknown, b: unknown) => a === null || b === null || a === b;
const met = (a: unknown, b: unknown) => a !== null && a === b;
/** The same load again, for example when the same table is given once a week. By its number, or by day and weight together with the truck or both ends of the route. */
const isSame = (a: LoadValues, b: LoadValues) => {
  if (a.ticket && b.ticket && a.date && a.date === b.date) return a.ticket === b.ticket && near(a.truck, b.truck);
  if (a.ref && b.ref) return a.ref === b.ref && near(a.date, b.date) && near(a.truck, b.truck);
  if (!met(a.date, b.date) || !met(a.kg, b.kg) || !near(a.truck, b.truck)) return false;
  return met(a.truck, b.truck) || ((met(a.fromPlace, b.fromPlace) || met(a.sender, b.sender)) && (met(a.toPlace, b.toPlace) || met(a.receiver, b.receiver)) && (["fromPlace", "sender", "toPlace", "receiver", "wasteCode"] as const).every((f) => near(a[f], b[f])));
};

/** A truck that was planned under this number has now been loaded, perhaps on another day than planned. */
const fitsPlan = (a: LoadValues, l: Load) => l.planned && !!a.ref && a.ref === l.ref && a.kg !== null && near(a.truck, l.truck);

export type Counts = { added: number; known: number; changed: number };
type Coming = { values: LoadValues; rowNo: number | null };
type Tx = Pick<Db, "insert" | "update">;

/** Compares what arrived with the main table: new loads, loads that are already there, and values that differ. */
async function compare(db: Db, companyId: number, coming: Coming[], newer: boolean) {
  const before = await listLoads(db, companyId, true), used = new Set<number>();
  const fresh: Coming[] = [], fill: { old: Load; set: Values }[] = [];
  let known = 0;
  for (const c of coming) {
    const old = before.find((l) => !used.has(l.id) && isSame(c.values, l)) ?? before.find((l) => !used.has(l.id) && fitsPlan(c.values, l));
    if (!old) { fresh.push(c); continue; }
    used.add(old.id);
    known++;
    // An empty place is always filled. A value that differs is replaced only when the way in says so, and never over what a person wrote here.
    const set = Object.fromEntries(FIELD_KEYS.filter((f) => c.values[f] !== null && c.values[f] !== old[f] && !old.byHand.includes(f) && (newer || old.planned || old[f] === null)).map((f) => [f, c.values[f]]));
    if (Object.keys(set).length) fill.push({ old, set });
  }
  return { fresh, fill, counts: { added: fresh.length, known, changed: fill.length } };
}

async function store(tx: Tx, companyId: number, { fresh, fill }: Awaited<ReturnType<typeof compare>>, from: { importId: number | null; sourceId: number | null }, by: By = "import"): Promise<number[]> {
  const ids: number[] = [];
  for (let i = 0; i < fresh.length; i += 500) ids.push(...(await tx.insert(loads).values(fresh.slice(i, i + 500).map((c) => ({ ...c.values, rowNo: c.rowNo, companyId, ...from }))).returning({ id: loads.id })).map((l) => l.id));
  for (const { old, set } of fill) {
    await tx.update(loads).set({ ...set, confirmed: old.confirmed.filter((f) => !(f in set)) }).where(mine(companyId, old.id));
    await tx.insert(changes).values(Object.entries(set).map(([field, v]) => ({ companyId, loadId: old.id, field, before: text(old[field as FieldKey]), after: text(v), by })));
  }
  return [...ids, ...fill.map((f) => f.old.id)];
}

const counted = (c: Counts) => ({ ...c, lastAt: sql`now()`, total: sql`${sources.total} + ${c.added}` });
export type Said = { same?: Same; unit?: "kg" | "t" | null; name?: string };

/** Puts the rows of a file into the main table and keeps what was said about the file for the next time. */
export async function finishImport(db: Db, companyId: number, id: number, fields: (FieldKey | null)[], said: Said = {}): Promise<Counts | null> {
  const file = await getImport(db, companyId, id);
  if (!file || file.doneAt || file.what !== "loads" || fields.length !== file.headers.length) return null;
  const places = await recall(db, companyId, "place"), source = file.sourceId ? await getSource(db, companyId, file.sourceId) : null;
  const same = said.same ?? source?.same ?? {}, unit = said.unit === undefined ? (source?.unit ?? null) : said.unit;
  const coming = file.rows.map((row, rowNo) => ({ values: readRow(file.headers, row, fields, places, same, unit), own: readRow(file.headers, row, fields, {}, {}, unit), total: row.some(isTotal), rowNo }))
    .filter((c) => fields.filter((f) => f && c.own[f] !== null).length >= 2 && !(c.total && !c.own.date)); // a total or a remark is not a load
  const found = await compare(db, companyId, coming, source?.newer ?? true);
  const matches: Match[] = fields.map((field, i) => ({ field, how: field === file.matches[i].field ? file.matches[i].how : "person" }));
  const columns = Object.fromEntries(file.headers.map((h, i) => [headingKey(h), fields[i] ?? "skip"] as const).filter(([k]) => k));
  return db.transaction(async (tx) => {
    // Two clicks on the button must not add the file twice.
    const [first] = await tx.update(imports).set({ matches, ...found.counts, doneAt: sql`now()` }).where(and(eq(imports.id, id), isNull(imports.doneAt))).returning({ id: imports.id });
    if (!first) return null;
    const way = { kind: file.kind, url: file.url, signature: signature(file.headers), columns, same, unit, ...counted(found.counts) };
    let sourceId = source?.id ?? null;
    if (sourceId) await tx.update(sources).set({ ...way, kind: source!.kind }).where(eq(sources.id, sourceId));
    else sourceId = (await tx.insert(sources).values({ ...way, total: found.counts.added, companyId, name: (said.name ?? file.fileName).replace(/\.(xlsx|xlsm|csv|tsv|txt|pdf)$/i, "").slice(0, 80) }).returning({ id: sources.id }))[0].id;
    await tx.update(imports).set({ sourceId }).where(eq(imports.id, id));
    const ids = await store(tx, companyId, found, { importId: id, sourceId });
    await remember(tx, companyId, "heading", columns);
    return { counts: found.counts, ids };
  }).then(async (r) => { if (r) await runRules(db, companyId, r.ids); return r?.counts ?? null; });
}

/** Loads a program sent. The values are clean already. */
export async function takeFromProgram(db: Db, companyId: number, sourceId: number | null, values: LoadValues[], by: By = "import"): Promise<Counts & { ids: number[] }> {
  const places = await recall(db, companyId, "place"), source = sourceId ? await getSource(db, companyId, sourceId) : null;
  const found = await compare(db, companyId, values.map((v) => ({ values: complete(v, places), rowNo: null })), by !== "assistant" && (source?.newer ?? true));
  const touched = await db.transaction(async (tx) => {
    const ids = await store(tx, companyId, found, { importId: null, sourceId }, by);
    if (sourceId) await tx.update(sources).set(counted(found.counts)).where(eq(sources.id, sourceId));
    return ids;
  });
  await runRules(db, companyId, touched);
  return { ...found.counts, ids: touched.slice(0, found.counts.added) };
}

/** A list of companies: fills the cards, one row for each company. Only what the list says is changed. */
export async function finishCompanies(db: Db, companyId: number, id: number, fields: (ListKey | null)[]): Promise<Counts | null> {
  const file = await getImport(db, companyId, id);
  if (!file || file.doneAt || file.what !== "companies" || fields.length !== file.headers.length || !fields.includes("name")) return null;
  const before = await listCards(db, companyId), counts: Counts = { added: 0, known: 0, changed: 0 };
  const rows = new Map<string, { name: string; set: Partial<Card> }>();
  for (const row of file.rows) {
    const cell = (k: ListKey) => { const i = fields.indexOf(k); return i < 0 ? null : row[i]; };
    const name = text(cell("name"))?.replace(/\s+/g, " ").trim().slice(0, 200), key = partyKey(name ?? "");
    if (!name || !key) continue;
    const set = Object.fromEntries(CARD_KEYS.map((k) => [k, cleanCard(k, cell(k))]).filter(([, v]) => v !== null));
    rows.set(key, { name, set: { ...rows.get(key)?.set, ...set } });
  }
  return db.transaction(async (tx) => {
    const [first] = await tx.update(imports).set({ matches: fields.map((field) => ({ field, how: "person" })) as unknown as Match[], doneAt: sql`now()` }).where(and(eq(imports.id, id), isNull(imports.doneAt))).returning({ id: imports.id });
    if (!first) return null;
    for (const [key, { name, set }] of rows) {
      const old = before.get(key);
      if (!old) counts.added++; else { counts.known++; if (CARD_KEYS.some((k) => set[k] && set[k] !== old[k])) counts.changed++; }
      if (Object.keys(set).length || !old) await tx.insert(parties).values({ companyId, key, name, ...set }).onConflictDoUpdate({ target: [parties.companyId, parties.key], set: { name, ...set } });
    }
    await tx.update(imports).set(counts).where(eq(imports.id, id));
    return counts;
  });
}

/* ---------- one load ---------- */

const mine = (companyId: number, id: number) => and(eq(loads.id, id), eq(loads.companyId, companyId));
const text = (v: unknown) => (v === null || v === undefined ? null : String(v));

/** Saves what a person typed. Returns the fields that could not be understood; then nothing is saved. */
export async function saveLoad(db: Db, companyId: number, id: number, typed: Partial<Record<FieldKey, string>>, by: By = "person", who: string | null = null): Promise<FieldKey[] | null> {
  const [old] = await db.select().from(loads).where(mine(companyId, id));
  if (!old) return null;
  const set: Record<string, string | number | null> = {}, bad: FieldKey[] = [];
  for (const f of FIELD_KEYS) {
    if (typed[f] === undefined) continue;
    const v = clean(f, typed[f], isWeight(f) ? "kg" : null);
    if (v === null && typed[f].trim()) bad.push(f);
    else if (v !== old[f]) set[f] = v;
  }
  if (bad.length) return bad;
  const net = byScales({ ...old, ...set } as LoadValues);
  if (net !== null && old.kg === null && !set.kg && ("gross" in set || "tare" in set)) set.kg = net;
  const touched = Object.keys(set) as FieldKey[];
  if (!touched.length) return [];
  const now = { ...old, ...set } as typeof old;
  await db.transaction(async (tx) => {
    await tx.update(loads).set({ ...set, byHand: [...new Set([...old.byHand, ...touched])], confirmed: old.confirmed.filter((f) => !(f in set)) }).where(mine(companyId, id));
    await tx.insert(changes).values(touched.map((field) => ({ companyId, loadId: id, field, before: text(old[field]), after: text(set[field]), by, who })));
    // A country named for a place is true for every load with that place.
    for (const [place, country] of [[now.fromPlace, set.fromCountry], [now.toPlace, set.toCountry]] as const) {
      if (!place || typeof country !== "string" || countryOfPlace(place)) continue;
      await remember(tx, companyId, "place", { [plain(place)]: country });
      await tx.update(loads).set({ fromCountry: country }).where(and(eq(loads.companyId, companyId), eq(loads.fromPlace, place), isNull(loads.fromCountry)));
      await tx.update(loads).set({ toCountry: country }).where(and(eq(loads.companyId, companyId), eq(loads.toPlace, place), isNull(loads.toCountry)));
    }
  });
  await runRules(db, companyId, [id]);
  return [];
}

/** "Yes, this unusual value is right." */
export async function confirmValue(db: Db, companyId: number, id: number, field: FieldKey, who: string | null = null) {
  const [old] = await db.select().from(loads).where(mine(companyId, id));
  if (!old || old.confirmed.includes(field)) return;
  await db.update(loads).set({ confirmed: [...old.confirmed, field] }).where(mine(companyId, id));
  await db.insert(changes).values({ companyId, loadId: id, field, before: text(old[field]), after: "confirmed", who });
}

export async function addLoad(db: Db, companyId: number, typed: Partial<Record<FieldKey, string>>, by: By = "person"): Promise<{ id: number } | { bad: FieldKey[] }> {
  const v = readRow([...FIELD_KEYS], FIELD_KEYS.map((f) => (isWeight(f) && typed[f] && !/[a-zа-я]/i.test(typed[f]) ? `${typed[f]} kg` : typed[f])), [...FIELD_KEYS], await recall(db, companyId, "place"));
  const bad = FIELD_KEYS.filter((f) => v[f] === null && typed[f]?.trim());
  if (bad.length) return { bad };
  const byHand = FIELD_KEYS.filter((f) => v[f] !== null);
  if (!byHand.length) return { bad: ["date"] };
  const [row] = await db.insert(loads).values({ ...v, companyId, byHand }).returning({ id: loads.id });
  if (by !== "person") await db.insert(changes).values(byHand.map((field) => ({ companyId, loadId: row.id, field, before: null, after: text(v[field]), by })));
  await runRules(db, companyId, [row.id]);
  return row;
}

/** The number a register gave. An empty number takes it back. */
export async function saveRecord(db: Db, companyId: number, id: number, register: Register, number: string, by: By = "person", who: string | null = null) {
  const [load] = await db.select({ id: loads.id }).from(loads).where(mine(companyId, id));
  if (!load) return;
  const value = number.trim().slice(0, 60), one = and(eq(records.loadId, id), eq(records.register, register));
  await db.transaction(async (tx) => {
    const [old] = await tx.select().from(records).where(one);
    if ((old?.number ?? "") === value) return;
    if (value) await tx.insert(records).values({ companyId, loadId: id, register, number: value }).onConflictDoUpdate({ target: [records.loadId, records.register], set: { number: value } });
    else await tx.delete(records).where(one);
    await tx.insert(changes).values({ companyId, loadId: id, field: register, before: old?.number ?? null, after: value || null, by, who });
  });
}

/** What only the printed papers want to know. */
export async function saveExtra(db: Db, companyId: number, id: number, typed: Partial<Record<string, string>>): Promise<Extra> {
  const extra = cleanExtra(typed);
  await db.update(loads).set({ extra }).where(mine(companyId, id));
  return extra;
}

/* ---------- the company's own rules ---------- */

export const listRules = (db: Db, companyId: number) => db.select().from(rules).where(eq(rules.companyId, companyId)).orderBy(desc(rules.id));
export const removeRule = (db: Db, companyId: number, id: number) => db.delete(rules).where(and(eq(rules.id, id), eq(rules.companyId, companyId)));

/** Returns the fields that could not be understood, or how many places the rule filled at once. */
export async function saveRule(db: Db, companyId: number, r: Omit<Rule, "id">): Promise<{ bad: FieldKey[] } | { filled: number }> {
  const value = clean(r.field, r.value), thenValue = clean(r.thenField, r.thenValue);
  const bad = [...(value === null ? [r.field] : []), ...(thenValue === null ? [r.thenField] : [])];
  if (bad.length) return { bad };
  const set = { thenValue: String(thenValue) };
  await db.insert(rules).values({ companyId, field: r.field, value: String(value), thenField: r.thenField, ...set }).onConflictDoUpdate({ target: [rules.companyId, rules.field, rules.value, rules.thenField], set });
  return { filled: await runRules(db, companyId) };
}

/** Fills empty places the rules know, in these loads or in all. A place a person emptied stays empty. */
export async function runRules(db: Db, companyId: number, ids?: number[]): Promise<number> {
  await loadedNow(db, companyId);
  const all = await listRules(db, companyId);
  if (!all.length || ids?.length === 0) return 0;
  const places = await recall(db, companyId, "place"), used = new Map<number, number>();
  const rows = await db.select().from(loads).where(and(eq(loads.companyId, companyId), ids && inArray(loads.id, ids.slice(0, 5000))));
  let filled = 0;
  await db.transaction(async (tx) => {
    for (const old of rows) {
      const did = apply(all, old, old.byHand);
      if (!did.length) continue;
      const now = complete({ ...old, ...Object.fromEntries(did.map((d) => [d.field, d.value])) }, places);
      const set = Object.fromEntries(FIELD_KEYS.filter((f) => old[f] === null && now[f] !== null).map((f) => [f, now[f]]));
      await tx.update(loads).set(set).where(eq(loads.id, old.id));
      await tx.insert(changes).values(Object.entries(set).map(([field, v]) => ({ companyId, loadId: old.id, field, before: null, after: text(v), by: "rule" as const })));
      for (const d of did) used.set(d.rule.id, (used.get(d.rule.id) ?? 0) + 1);
      filled += did.length;
    }
    for (const [id, n] of used) await tx.update(rules).set({ used: sql`${rules.used} + ${n}` }).where(eq(rules.id, id));
  });
  return filled;
}

/* ---------- questions ---------- */

export type LoadQuestion = Question & { load: Load };
export type CardQuestion = { name: string; keys: CardKey[]; registers: Register[]; loads: Load[] };
export type Open = LoadQuestion & { suggestion: Suggestion | null; inFile: string | null; alsoFills: number };

/** Every open question about a load, the oldest load first. Only the one on screen gets its suggestion worked out. */
export const listQuestions = (all: Load[]): LoadQuestion[] => [...all].reverse().flatMap((load) => openIn(load).map((q) => ({ ...q, load })));

/** One question for each company the registers know too little about, the one that holds up the most loads first. */
export function listCardQuestions(all: Load[]): CardQuestion[] {
  const out = new Map<string, CardQuestion>();
  for (const load of all) {
    for (const [r, lacks] of Object.entries(load.lacks) as [Register, Lack[]][]) {
      for (const { name, keys } of lacks) {
        const q = out.get(partyKey(name)) ?? { name, keys: [], registers: [], loads: [] };
        q.keys = CARD_KEYS.filter((k) => q.keys.includes(k) || keys.includes(k));
        q.registers = REGISTERS.filter((x) => q.registers.includes(x) || x === r);
        if (!q.loads.includes(load)) q.loads.push(load);
        out.set(partyKey(name), q);
      }
    }
  }
  return [...out.values()].sort((a, b) => b.loads.length - a.loads.length || a.name.localeCompare(b.name));
}
export const countOpen = (all: Load[]) => listQuestions(all).length + listCardQuestions(all).length;

export async function prepareQuestion(db: Db, companyId: number, all: Load[], q: Question & { load: Load }): Promise<Open> {
  const { load, field } = q;
  let inFile: string | null = null;
  if (load.importId && load.rowNo !== null && q.why === "missing") {
    const file = await getImport(db, companyId, load.importId);
    const col = file?.matches.findIndex((m) => m.field === field) ?? -1;
    inFile = col >= 0 ? text(file!.rows[load.rowNo]?.[col])?.trim() || null : null;
  }
  const place = field === "fromCountry" ? load.fromPlace : field === "toCountry" ? load.toPlace : null;
  const alsoFills = place ? all.filter((l) => l.id !== load.id && ((l.fromPlace === place && !l.fromCountry) || (l.toPlace === place && !l.toCountry))).length : 0;
  return { ...q, suggestion: suggest(q, load, all.filter((l) => l.id !== load.id)), inFile, alsoFills };
}

/** What the company has written before, so that nobody types the same name twice. */
export function known(all: Load[], field: FieldKey): string[] {
  const n = new Map<string, number>();
  for (const l of all) if (l[field] !== null) n.set(String(l[field]), (n.get(String(l[field])) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([v]) => v);
}

export const removeImport = async (db: Db, companyId: number, id: number) => {
  // Only a file that was never put into the table can be thrown away.
  await db.delete(imports).where(and(eq(imports.companyId, companyId), eq(imports.id, id), isNull(imports.doneAt)));
};
