"use server";

import fs from "node:fs/promises";
import path from "node:path";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { CARD_KEYS, COMPANY_LIST, LIST_KEYS, type CardKey } from "@/core/cards";
import { FIELD_KEYS, isField, type FieldKey } from "@/core/fields";
import { PACKAGING, RECOVERY } from "@/core/pakis";
import { readPasted, readTable, type ReadError } from "@/core/read";
import { HOWS, isRegister, STEPS, WAY, type How } from "@/core/registers";
import { isPaperKind, type Found } from "@/core/paper";
import { isPart, isRole, PARTS, type Part, type Role } from "@/core/people";
import { COUNTRIES } from "@/core/places";
import { RULE_IF, RULE_THEN } from "@/core/rules";
import { TOOLS, WORKS } from "@/core/setup";
import { lookUpFirm, type Firm } from "@/core/registry";
import { csvAddress, fetchSheet, type SheetError } from "@/core/sheet-link";
import { db } from "@/db";
import { putKnown, takeFile, type Taken } from "@/db/door";
import { invoiceOf } from "@/db/money";
import { makeKey, MAYS, removeKey, type May } from "@/db/keys";
import { isWayBack } from "@/core/find";
import { putBack, throwPaper as binPaper } from "@/db/bin";
import { addPaper, freePaper, getPaper, placeWaiting, savePrefs, settlePaper } from "@/db/papers";
import { readerReady, readPaper, readWaiting } from "@/db/reading";
import { addLoad, cleanSame, confirmValue, finishCompanies, finishImport, getImport, getSource, listOutlets, listRules, removeImport, removeRule, removeSource, saveCard, saveExtra, saveLoad, saveOutlet, saveRecord, saveRule, saveSource, startImport, type Counts, type Origin } from "@/db/work";
import { fillPractice } from "@/db/practice";
import { foundCompany, invite, setDomain, setRole, uninvite } from "@/db/people";
import { address, isLocal } from "@/db/sign-in";
import { isLang } from "@/text";
import { done, here, number } from "@/app/ask";
import { language, me, session } from "@/app/session";

// Anyone who can reach the app can call these. They check who is asking and what they get, and touch only the chosen company.

/** Who gives something, and whether this person may see the bank account. */
const giver = async () => { const { user, may } = await session(); return { who: user.email, money: may("money") }; };
const remember = async (what: "lang" | "company", value: string) => (await cookies()).set(what, value, { maxAge: 31536000, sameSite: "lax", httpOnly: true, secure: address().startsWith("https:"), path: "/" });

export async function choose(what: "lang" | "company", value: string) {
  const ok = what === "lang" ? isLang(value) : what === "company" && (await me()).companies.some((c) => String(c.id) === value);
  if (ok) await remember(what, value);
  done();
}

/* ---------- data in ---------- */

export type GiveState = { error: ReadError } | null;
const kindOf = (what: unknown) => (what === "companies" ? "companies" : "loads");
const wordsFor = (what: Origin["what"]) => (what === "companies" ? COMPANY_LIST : undefined);

export async function giveFile(form: FormData): Promise<GiveState> {
  const file = form.get("file"), what = kindOf(form.get("what"));
  if (!(file instanceof File) || !file.size) return { error: "notTable" };
  const { db, company } = await here(), table = await readTable(file.name, new Uint8Array(await file.arrayBuffer()), wordsFor(what));
  if (typeof table === "string") return { error: table };
  redirect(`/give/${await startImport(db, company, file.name, table, { what })}`);
}

export async function givePasted(text: string): Promise<GiveState> {
  if (typeof text !== "string" || !text.trim()) return { error: "noHeadings" };
  const { db, company } = await here(), table = await readPasted(text);
  if (typeof table === "string") return { error: table };
  redirect(`/give/${await startImport(db, company, (await session()).t.match.pasted, table, { kind: "paste" })}`);
}

/** Any file: a table, a paper, a letter. One file in one call; the browser sends several one after another. */
export async function giveAny(form: FormData): Promise<Taken[]> {
  const file = form.get("file");
  if (!(file instanceof File)) return [];
  const { db, company } = await here();
  const out = await takeFile(db, company, file.name, new Uint8Array(await file.arrayBuffer()), { straight: form.get("straight") === "yes", loadId: number(form.get("load")) || null, ...(await giver()) });
  if (out.some((t) => t.what === "table" && t.counts)) await placeWaiting(db, company);
  if (out.some((t) => t.what === "paper" && !t.again)) after(() => readWaiting(db, company));
  done();
  return out;
}

const PRACTICE = { excel: "practice-table.xlsx", pdf: "practice-list.pdf", companies: "practice-companies.xlsx" } as const;
export async function givePractice(kind: keyof typeof PRACTICE | "paper") {
  if (kind === "paper") return givePracticePaper();
  if (!Object.hasOwn(PRACTICE, kind)) return;
  const name = PRACTICE[kind], what = kindOf(kind);
  const table = await readTable(name, await fs.readFile(path.join(process.cwd(), "samples", name)), wordsFor(what));
  if (typeof table === "string") throw new Error(`The practice file cannot be read: ${table}`);
  const { db, company } = await here();
  redirect(`/give/${await startImport(db, company, name, table, { what })}`);
}

export type SheetState = { error: SheetError | ReadError } | { counts: Counts } | null;

async function openSheet(link: string): Promise<{ error: SheetError | ReadError } | { id: number }> {
  const { db, company } = await here(), got = await fetchSheet(link);
  if (typeof got === "string") return { error: got };
  const table = await readTable("sheet.csv", got.bytes);
  // The address is kept without anything extra a person may have copied along with it.
  return typeof table === "string" ? { error: table } : { id: await startImport(db, company, got.name || "Google Sheets", table, { kind: "sheet", url: csvAddress(link) && link.trim().slice(0, 500) }) };
}
export async function giveSheet(link: string): Promise<SheetState> {
  if (typeof link !== "string") return { error: "notSheet" };
  const got = await openSheet(link);
  if ("error" in got) return got;
  redirect(`/give/${got.id}`);
}

/** Opens a known sheet again. When it has no new columns, the loads go straight into the table. */
export async function fetchAgain(id: number): Promise<SheetState> {
  const { db, company } = await here();
  const way = await getSource(db, company, number(id));
  if (way?.kind !== "sheet" || !way.url) return null;
  const got = await openSheet(way.url);
  if ("error" in got) return got;
  const counts = await putKnown(db, company, got.id);
  if (!counts) redirect(`/give/${got.id}`);
  await placeWaiting(db, company);
  done();
  return { counts };
}

type Said = { same: Partial<Record<string, string>>; unit: string };
const unitSaid = (u: unknown) => (u === "kg" || u === "t" ? u : null);
const strings = (o: unknown) => Object.fromEntries(Object.entries(o && typeof o === "object" ? o : {}).filter((e): e is [string, string] => typeof e[1] === "string").map(([k, v]) => [k, v.slice(0, 300)]));

/** Returns the fields that could not be understood; otherwise goes to the table. */
export async function putInTable(id: number, fields: (string | null)[], said?: Said): Promise<FieldKey[]> {
  const clean = Array.isArray(fields) ? fields.map((f) => (isField(f) ? f : null)) : [];
  const used = clean.filter((f) => f !== null);
  if (new Set(used).size !== used.length || !used.length) return [];
  const { same, bad } = cleanSame(strings(said?.same));
  if (bad.length) return bad;
  const { db, company } = await here();
  await finishImport(db, company, number(id), clean, { same, unit: unitSaid(said?.unit) });
  await placeWaiting(db, company);
  done();
  redirect("/loads");
}

export async function putCompanies(id: number, fields: (string | null)[]) {
  const clean = Array.isArray(fields) ? fields.map((f) => LIST_KEYS.find((k) => k === f) ?? null) : [];
  const used = clean.filter((f) => f !== null);
  if (new Set(used).size !== used.length || !used.includes("name")) return;
  const { db, company } = await here();
  await finishCompanies(db, company, number(id), clean);
  done();
  redirect("/settings/companies");
}

export async function saveWay(id: number, said: Said & { name: string; newer: boolean; columns: Record<string, string> }): Promise<FieldKey[]> {
  const { db, company } = await here();
  const way = await getSource(db, company, number(id));
  if (!way) return [];
  const { same, bad } = cleanSame(strings(said?.same));
  if (bad.length) return bad;
  const chosen = strings(said.columns), used = Object.values(chosen).filter(isField);
  // Only headings this table really has, and no two of them for one field.
  const columns = new Set(used).size === used.length ? Object.fromEntries(Object.keys(way.columns).map((h) => [h, isField(chosen[h]) ? chosen[h] : "skip"])) : way.columns;
  await saveSource(db, company, way.id, { name: String(said.name ?? "").trim().slice(0, 80) || way.name, same, unit: unitSaid(said.unit), newer: said.newer !== false, columns });
  done();
  return [];
}

export async function forgetWay(id: number) {
  const { db, company } = await here("company");
  await removeSource(db, company, number(id));
  done();
  redirect("/settings");
}

export async function throwAway(id: number) {
  const { db, company } = await here();
  const file = await getImport(db, company, number(id));
  await removeImport(db, company, number(id));
  done();
  redirect(file?.what === "companies" ? "/settings/companies" : "/give");
}

/** lost: the load is not there any more. */
export type SaveState = { bad: FieldKey[]; typed: Partial<Record<FieldKey, string>>; at: number; lost?: boolean } | null;

const typedIn = (form: FormData) =>
  Object.fromEntries(FIELD_KEYS.flatMap((f) => { const v = form.get(f); return typeof v === "string" ? [[f, v.slice(0, 300)]] : []; })) as Partial<Record<FieldKey, string>>;

export async function saveSheet(_: SaveState, form: FormData): Promise<SaveState> {
  const typed = typedIn(form), id = number(form.get("id"));
  const { db, company, who } = await here();
  if (!id) {
    const res = await addLoad(db, company, typed);
    if ("bad" in res) return { bad: res.bad, typed, at: Date.now() };
    done();
    redirect(`/load/${res.id}`);
  }
  const bad = await saveLoad(db, company, id, typed, "person", who);
  if (bad && !bad.length) done();
  return { bad: bad ?? [], typed, at: Date.now(), lost: !bad };
}

/* ---------- papers ---------- */

/** A drawn transport note with invented companies. What stands on it was written down beforehand, so it works without the reading service. */
export async function givePracticePaper() {
  const [bytes, reading] = await Promise.all(["practice-note.jpg", "practice-note.json"].map((f) => fs.readFile(path.join(process.cwd(), "samples", f))));
  const { db, company } = await here();
  const p = await addPaper(db, company, { name: "practice-note.jpg", type: "image/jpeg", bytes: new Uint8Array(bytes), kind: "note", found: JSON.parse(reading.toString("utf8")) as Found });
  done();
  redirect(p.settled ? `/load/${p.loadId}` : `/paper/${p.id}`);
}

/** Returns the fields that could not be understood. */
export async function settle(id: number, to: number | "new", typed: Partial<Record<string, string>>, kind: string, next: string): Promise<FieldKey[]> {
  const { db, company, who } = await here();
  const said = Object.fromEntries(Object.entries(strings(typed)).filter(([f]) => isField(f)));
  const r = await settlePaper(db, company, number(id), to === "new" ? "new" : number(to), said, isPaperKind(kind) ? kind : undefined, who);
  if (r && "bad" in r) return r.bad;
  if (r) await placeWaiting(db, company);
  done();
  redirect(next === "check" ? "/check" : r ? `/load/${r.loadId}` : "/papers");
}
export async function unsettle(id: number) {
  const { db, company } = await here();
  await freePaper(db, company, number(id));
  done();
  redirect(`/paper/${number(id)}`);
}
/** Into the bin. Says where it lies there, so that it can be taken back at once, and which page is about it now. */
export async function throwPaper(id: number): Promise<{ bin: number; to: string } | null> {
  const { db, company, who } = await here();
  const p = await getPaper(db, company, number(id)), invoice = p && (await invoiceOf(db, company, p.id));
  // The paper behind an invoice stays as long as the invoice does.
  if (invoice) redirect(`/money/${invoice}`);
  const bin = await binPaper(db, company, number(id), who);
  done();
  return bin ? { bin, to: p?.loadId ? `/load/${p.loadId}` : "/papers" } : null;
}
/** Papers come back by the right that throws them away, invoices by theirs. */
export async function takeFromBin(id: number): Promise<"there" | null> {
  const back = await bringBack(id);
  if (back === "there") return back;
  redirect(back ?? "/bin");
}
/** The same for "Undo": says where the thing is now, and whoever asks decides whether to go there. */
export async function bringBack(id: number): Promise<string | null> {
  const { user, company, may } = await session(), what = [...(may("loads") ? (["paper"] as const) : []), ...(may("approve") ? (["invoice"] as const) : [])];
  if (!what.length) redirect("/no-right");
  const back = await putBack(await db(), company.id, number(id), what, user.email);
  done();
  return back === "there" ? back : back ? (back.what === "paper" ? `/paper/${back.id}` : `/money/${back.id}`) : null;
}
export async function readAgain(id: number) {
  const { db, company } = await here();
  await readPaper(db, company, number(id));
  done();
}
/** Only a clear yes on the page with the explanation switches it on. */
export async function setReader(on: boolean, back: string | null = null) {
  const { db, company } = await here("company");
  await savePrefs(db, company, { reader: on === true && readerReady() });
  if (on === true) after(() => readWaiting(db, company));
  done();
  const to = isWayBack(back);
  if (to) redirect(to);
}
export async function saveForPapers(id: number, typed: Partial<Record<string, string>>) {
  const { db, company } = await here();
  await saveExtra(db, company, number(id), strings(typed));
  done();
}

/* ---------- own rules, first set-up ---------- */

export type RuleState = { bad: string[] } | { filled: number } | null;
export async function addRule(r: { field: string; value: string; thenField: string; thenValue: string }): Promise<RuleState> {
  const { field, value, thenField, thenValue } = strings(r);
  if (!isField(field) || !RULE_IF.includes(field) || !isField(thenField) || !RULE_THEN.includes(thenField) || field === thenField) return { bad: ["field"] };
  const { db, company } = await here();
  const got = await saveRule(db, company, { field, value: value ?? "", thenField, thenValue: thenValue ?? "" });
  if ("filled" in got) done();
  return got;
}
/** Gives the rule back as it was, so that it can be made again when it went by mistake. */
export async function dropRule(id: number): Promise<{ field: string; value: string; thenField: string; thenValue: string } | null> {
  const { db, company } = await here(), was = (await listRules(db, company)).find((r) => r.id === number(id));
  await removeRule(db, company, number(id));
  done();
  return was ? { field: was.field, value: was.value, thenField: was.thenField, thenValue: was.thenValue } : null;
}
export async function saveStart(said: { work: string[]; uses: string[] }) {
  const { db, company } = await here("company");
  await savePrefs(db, company, { work: WORKS.filter((w) => said?.work?.includes?.(w)), uses: TOOLS.filter((w) => said?.uses?.includes?.(w)) });
  done();
}
/* ---------- people, companies, parts ---------- */

/** Companies a person runs. Working in the companies of others is not counted. */
const tooMany = (all: { role: Role }[]) => all.filter((c) => c.role === "owner").length >= (isLocal() ? 20 : 5);
/** Goes over to the new company at once. */
export async function makeCompany(name: string, country: string): Promise<boolean> {
  if (typeof name !== "string" || !name.trim() || !COUNTRIES.some((c) => c === country)) return false;
  const { user, companies } = await me();
  if (tooMany(companies)) return false;
  await remember("company", String(await foundCompany(await db(), user.id, name.trim().slice(0, 120), country)));
  redirect("/settings/start");
}
/** An invented company with invented loads, to look around. */
export async function makePractice(): Promise<void> {
  const { user, companies } = await me(), { t } = await language(), base = await db();
  if (tooMany(companies)) return;
  const id = await foundCompany(base, user.id, t.welcome.practiceName, "EE");
  const table = await readTable(PRACTICE.excel, await fs.readFile(path.join(process.cwd(), "samples", PRACTICE.excel)));
  await fillPractice(base, id, t.welcome.practiceName, typeof table === "string" ? null : table, user.email);
  await remember("company", String(id));
  redirect("/today");
}

export type InviteState = { what: Awaited<ReturnType<typeof invite>> | "last" | "domain"; at: number } | null;
export async function letSomebodyIn(_: InviteState, form: FormData): Promise<InviteState> {
  const role = form.get("role"), { db, company } = await here("company");
  if (!isRole(role)) return null;
  const what = await invite(db, company, String(form.get("email") ?? ""), role);
  if (what !== "bad") done();
  return { what, at: Date.now() };
}
export async function takeBack(email: string) {
  const { db, company } = await here("company");
  await uninvite(db, company, String(email).slice(0, 200));
  done();
}
/** An invitation that was taken back by mistake. */
export async function askAgain(email: string, role: Role) {
  if (!isRole(role)) return;
  const { db, company } = await here("company");
  await invite(db, company, String(email).slice(0, 200), role);
  done();
}
/** role null takes the person out of the company. */
export async function changePerson(userId: string, role: Role | null): Promise<boolean> {
  if (typeof userId !== "string" || (role !== null && !isRole(role))) return false;
  const { db, company } = await here("company");
  const ok = await setRole(db, company, userId, role);
  done();
  return ok;
}
export async function openDomain(role: Role | null): Promise<boolean> {
  if (role !== null && !isRole(role)) return false;
  const { db, company } = await here("company");
  const ok = await setDomain(db, company, (await me()).user, role);
  done();
  return ok;
}
export async function setPart(part: Part, on: boolean) {
  if (!isPart(part)) return;
  const { db, company } = await here("company"), { prefs } = await session();
  const now = new Set(prefs.parts);
  if (on === true) { now.add(part); if (part === "books") now.add("invoices"); } else { now.delete(part); if (part === "invoices") now.delete("books"); }
  await savePrefs(db, company, { parts: PARTS.filter((p) => now.has(p)) });
  done();
}

/** One answer to one question. An empty answer is not an answer. */
export async function answer(_: SaveState, form: FormData): Promise<SaveState> {
  const field = form.get("field"), value = form.get("value");
  if (!isField(field) || typeof value !== "string") return null;
  if (!value.trim()) return { bad: [field], typed: {}, at: Date.now() };
  const { db, company, who } = await here();
  const bad = (await saveLoad(db, company, number(form.get("id")), { [field]: value.slice(0, 300) }, "person", who)) ?? [];
  // "Always, when the material is this." The rule also answers the same question for other loads.
  const by = form.get("by"), when = form.get("when");
  if (!bad.length && isField(by) && typeof when === "string" && RULE_IF.includes(by) && RULE_THEN.includes(field)) await saveRule(db, company, { field: by, value: when.slice(0, 300), thenField: field, thenValue: value.slice(0, 300) });
  if (!bad.length) done();
  return { bad, typed: { [field]: value }, at: Date.now() };
}

export async function keepValue(id: number, field: FieldKey) {
  if (!isField(field)) return;
  const { db, company, who } = await here();
  await confirmValue(db, company, number(id), field, who);
  done();
}

export async function saveNumber(id: number, register: string, value: string) {
  if (!isRegister(register) || typeof value !== "string") return;
  const { db, company, who } = await here();
  await saveRecord(db, company, number(id), register, value, "person", who);
  done();
}

/* ---------- companies ---------- */

/** Returns what could not be understood. Nothing filled in at all counts as the first field. */
export async function saveCompany(name: string, typed: Partial<Record<CardKey, string>>, needSome = false): Promise<CardKey[]> {
  if (typeof name !== "string" || !name.trim()) return ["code"];
  const said = Object.fromEntries(CARD_KEYS.flatMap((k) => { const v = strings(typed)[k]; return v === undefined ? [] : [[k, v]]; })) as Partial<Record<CardKey, string>>;
  if (needSome && !Object.values(said).some((v) => v.trim())) return [Object.keys(said)[0] as CardKey];
  const { db, company } = await here();
  const bad = await saveCard(db, company, name, said);
  if (!bad.length) done();
  return bad;
}

export async function lookUp(name: string): Promise<Firm[] | null> {
  await here();
  return typeof name === "string" ? lookUpFirm(name.slice(0, 200)) : [];
}

/* ---------- data out ---------- */

export async function setOutlet(register: string, set: { how?: string; step?: string; on?: boolean; waste?: string; recovery?: string }) {
  if (!isRegister(register) || !set || typeof set !== "object") return;
  const { db, company } = await here();
  const now = (await listOutlets(db, company))[register];
  if (HOWS[WAY[register]].includes(set.how as How)) await saveOutlet(db, company, register, { how: set.how as How });
  if (STEPS[register].some((s) => s.key === set.step && s.by === "you")) await saveOutlet(db, company, register, { done: [...now.done.filter((k) => k !== set.step), ...(set.on ? [set.step!] : [])] });
  if (register === "PAKIS" && set.waste && Object.hasOwn(PACKAGING, set.waste)) {
    const { [set.waste]: _, ...rest } = now.recovery;
    await saveOutlet(db, company, register, { recovery: RECOVERY.includes(set.recovery as (typeof RECOVERY)[number]) ? { ...rest, [set.waste]: set.recovery! } : rest });
  }
  done();
}

/** The key is given back once. LADO itself cannot show it again. */
export async function newKey(name: string, may: May): Promise<string | null> {
  if (typeof name !== "string" || !name.trim() || !MAYS.includes(may)) return null;
  const { db, company } = await here("company");
  const secret = await makeKey(db, company, name.trim().slice(0, 80), may);
  done();
  return secret;
}

export async function takeKey(id: number) {
  const { db, company } = await here("company");
  await removeKey(db, company, number(id));
  done();
}
