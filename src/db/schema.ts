import { bigint, boolean, customType, index, integer, jsonb, pgTable, primaryKey, serial, text, timestamp, uniqueIndex, doublePrecision, type AnyPgColumn } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { Cell } from "@/core/clean";
import type { Match } from "@/core/match";
import type { FieldKey } from "@/core/fields";
import type { Found, PaperKind } from "@/core/paper";
import type { Extra } from "@/core/forms";
import type { Account, Move } from "@/core/books";
import type { Own } from "@/core/einvoice";
import type { InvoiceKind, InvoiceStep, PayBy, Tax, Way } from "@/core/invoice";
import type { Part, Role } from "@/core/people";
import type { Trouble } from "@/core/reader";

const when = (name: string) => timestamp(name, { withTimezone: true, mode: "string" });
const bytea = customType<{ data: Uint8Array }>({ dataType: () => "bytea" });

export const companies = pgTable("companies", {
  id: serial().primaryKey(),
  name: text().notNull(),
  country: text().notNull(),
  /** People with an address at this domain come in by themselves, as this kind of person. Off when empty. */
  domain: text(),
  domainRole: text("domain_role").$type<Role>(),
  /** How many papers a day the reading service may read for this company once LADO is online. Raised by hand for a company that pays. */
  readsADay: integer("reads_a_day").notNull().default(20),
  /** What stands on our own invoices. */
  own: jsonb().$type<Partial<Omit<Own, "name" | "country">>>().notNull().default({}),
  createdAt: when("created_at").notNull().defaultNow(),
});

/* ---------- people. user, session, account, verification and rate_limit belong to the sign-in library ---------- */
const moment = (name: string) => timestamp(name, { withTimezone: true });
export const user = pgTable("user", {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text(),
  createdAt: moment("created_at").notNull().defaultNow(),
  updatedAt: moment("updated_at").notNull().defaultNow(),
});
const person = () => text("user_id").notNull().references(() => user.id, { onDelete: "cascade" });
export const session = pgTable("session", {
  id: text().primaryKey(),
  expiresAt: moment("expires_at").notNull(),
  token: text().notNull().unique(),
  createdAt: moment("created_at").notNull().defaultNow(),
  updatedAt: moment("updated_at").notNull().defaultNow(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: person(),
}, (t) => [index("session_user").on(t.userId)]);
export const account = pgTable("account", {
  id: text().primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: person(),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: moment("access_token_expires_at"),
  refreshTokenExpiresAt: moment("refresh_token_expires_at"),
  scope: text(),
  password: text(),
  createdAt: moment("created_at").notNull().defaultNow(),
  updatedAt: moment("updated_at").notNull().defaultNow(),
}, (t) => [index("account_user").on(t.userId)]);
export const verification = pgTable("verification", {
  id: text().primaryKey(),
  identifier: text().notNull(),
  value: text().notNull(),
  expiresAt: moment("expires_at").notNull(),
  createdAt: moment("created_at").notNull().defaultNow(),
  updatedAt: moment("updated_at").notNull().defaultNow(),
}, (t) => [index("verification_identifier").on(t.identifier)]);
export const rateLimit = pgTable("rate_limit", {
  id: text().primaryKey(),
  key: text().notNull().unique(),
  count: integer().notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

/** Who works in which company. A person can be in several. */
export const members = pgTable("members", {
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  userId: person(),
  role: text().$type<Role>().notNull(),
  createdAt: when("created_at").notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.companyId, t.userId] }), index("members_user").on(t.userId)]);

/** An address that may come in. The person signs in with it and is in; no link has to be sent. */
export const invites = pgTable("invites", {
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  email: text().notNull(),
  role: text().$type<Role>().notNull(),
  createdAt: when("created_at").notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.companyId, t.email] }), index("invites_email").on(t.email)]);

/** Somebody who was removed. The open door for the company's own domain stays shut for this address until a person asks them in again. */
export const outs = pgTable("outs", {
  companyId: integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" }),
  email: text().notNull(),
}, (t) => [primaryKey({ columns: [t.companyId, t.email] })]);

const company = () => integer("company_id").notNull().references(() => companies.id, { onDelete: "cascade" });

export type Same = Partial<Record<FieldKey, string>>;

/** A way in: one kind of file, one Google sheet, or one program. What a person said about it is used the next time. */
export const sources = pgTable("sources", {
  id: serial().primaryKey(),
  companyId: company(),
  kind: text().$type<"file" | "paste" | "sheet" | "program">().notNull(),
  name: text().notNull(),
  url: text(),
  /** The headings in one line. A file with the same headings is the same way in. */
  signature: text().notNull().default(""),
  columns: jsonb().$type<Record<string, string>>().notNull().default({}),
  /** What is the same in every row and is not written in the file. */
  same: jsonb().$type<Same>().notNull().default({}),
  unit: text().$type<"kg" | "t">(),
  /** A load that is already in the table takes the newer values. */
  newer: boolean().notNull().default(true),
  lastAt: when("last_at"),
  total: integer().notNull().default(0),
  added: integer().notNull().default(0),
  known: integer().notNull().default(0),
  changed: integer().notNull().default(0),
}, (t) => [index("sources_company").on(t.companyId)]);

/** A file as it arrived. The rows stay as they were, so a wrong column can be matched again. */
export const imports = pgTable("imports", {
  id: serial().primaryKey(),
  companyId: company(),
  /** loads, or a list of companies with their codes and addresses. */
  what: text().$type<"loads" | "companies">().notNull().default("loads"),
  kind: text().$type<"file" | "paste" | "sheet">().notNull().default("file"),
  url: text(),
  sourceId: integer("source_id").references(() => sources.id, { onDelete: "set null" }),
  fileName: text("file_name").notNull(),
  headers: jsonb().$type<string[]>().notNull(),
  rows: jsonb().$type<Cell[][]>().notNull(),
  matches: jsonb().$type<Match[]>().notNull(),
  createdAt: when("created_at").notNull().defaultNow(),
  doneAt: when("done_at"),
  added: integer().notNull().default(0),
  known: integer().notNull().default(0),
  changed: integer().notNull().default(0),
}, (t) => [index("imports_company").on(t.companyId)]);

/** The main table: one load, one row. */
export const loads = pgTable("loads", {
  id: serial().primaryKey(),
  companyId: company(),
  importId: integer("import_id").references(() => imports.id, { onDelete: "set null" }),
  sourceId: integer("source_id").references(() => sources.id, { onDelete: "set null" }),
  /** Which row of the file this load came from, to show what the file said. */
  rowNo: integer("row_no"),
  date: text(),
  ref: text(),
  sender: text(),
  fromPlace: text("from_place"),
  fromCountry: text("from_country"),
  receiver: text(),
  toPlace: text("to_place"),
  toCountry: text("to_country"),
  material: text(),
  wasteCode: text("waste_code"),
  kg: integer(),
  gross: integer(),
  tare: integer(),
  ticket: text(),
  carrier: text(),
  truck: text(),
  trailer: text(),
  /** Fields a person filled in or changed here. */
  byHand: jsonb("by_hand").$type<string[]>().notNull().default([]),
  /** Unusual values a person has said are right. */
  confirmed: jsonb().$type<string[]>().notNull().default([]),
  /** What only the printed papers want to know. */
  extra: jsonb().$type<Extra>().notNull().default({}),
  /** Only thought of: it has not been loaded yet, so no register and no question. */
  planned: boolean().notNull().default(false),
  /** The day the truck was unloaded, and what the receiver weighed. */
  arrived: text(),
  there: integer(),
  dealId: integer("deal_id").references((): AnyPgColumn => deals.id, { onDelete: "set null" }),
  /** Agreed for this load alone, in ten-thousandths of a euro: for a tonne, for a tonne, for the whole way. What is empty comes from the deal. */
  buy: integer(), sell: integer(), haul: integer(),
  /** A difference between the two weights that somebody has seen and left so. */
  offOk: integer("off_ok"),
  /** Goes up when a link for the driver is taken back, so that older links stop working. */
  linkNo: integer("link_no").notNull().default(0),
  createdAt: when("created_at").notNull().defaultNow(),
}, (t) => [index("loads_company_date").on(t.companyId, t.date)]);
const load = () => integer("load_id").notNull().references(() => loads.id, { onDelete: "cascade" });

/** The number a register gave back. */
export const records = pgTable("records", {
  id: serial().primaryKey(),
  companyId: company(),
  loadId: load(),
  register: text().notNull(),
  number: text().notNull(),
  createdAt: when("created_at").notNull().defaultNow(),
}, (t) => [uniqueIndex("records_once").on(t.loadId, t.register)]);

/** Who changed a value. import: a newer file or a program. assistant: an assistant program with a key. */
export type By = "person" | "import" | "rule" | "paper" | "assistant" | "driver";
/** Every change: what stood there before, what stands there now, and who did it. */
export const changes = pgTable("changes", {
  id: serial().primaryKey(),
  companyId: company(),
  loadId: load(),
  field: text().notNull(),
  before: text(),
  after: text(),
  by: text().$type<By>().notNull().default("person"),
  /** The address of the person, when a person did it. */
  who: text(),
  createdAt: when("created_at").notNull().defaultNow(),
}, (t) => [index("changes_load").on(t.loadId)]);

/** What a company has told us once and should not be asked again. */
export const memory = pgTable("memory", {
  companyId: company(),
  kind: text().$type<"heading" | "place">().notNull(),
  key: text().notNull(),
  value: text().notNull(),
}, (t) => [primaryKey({ columns: [t.companyId, t.kind, t.key] })]);

/** What is known about every company in the loads, the user's own included. */
export const parties = pgTable("parties", {
  id: serial().primaryKey(),
  companyId: company(),
  key: text().notNull(),
  name: text().notNull(),
  code: text(),
  address: text(),
  contact: text(),
  phone: text(),
  email: text(),
  vatNo: text("vat_no"),
  /** Bank accounts seen on invoices a person has said yes to. A new one is asked about. */
  banks: jsonb().$type<string[]>().notNull().default([]),
  /** Days to pay on invoices we write, and the account in the books their invoices usually go to. */
  days: integer(),
  account: text(),
  /** How far a weight may be apart with this company: kilograms, and hundredths of a percent. Empty: as with everybody. */
  slack: integer(),
  slackPct: integer("slack_pct"),
}, (t) => [uniqueIndex("parties_once").on(t.companyId, t.key)]);

/** How loads go to a register. No row means: copied by hand. */
export const outlets = pgTable("outlets", {
  companyId: company(),
  register: text().notNull(),
  how: text().$type<"hand" | "button" | "self" | "off">().notNull().default("hand"),
  /** Steps towards the connection that are done. */
  done: jsonb().$type<string[]>().notNull().default([]),
  /** PAKIS wants a recovery code for each kind of packaging. */
  recovery: jsonb().$type<Record<string, string>>().notNull().default({}),
}, (t) => [primaryKey({ columns: [t.companyId, t.register] })]);

/** A key for a program. Only its fingerprint is kept, so a lost key cannot be read here. */
export const keys = pgTable("keys", {
  id: serial().primaryKey(),
  companyId: company(),
  name: text().notNull(),
  may: text().$type<"give" | "take" | "table" | "look" | "help">().notNull(),
  hash: text().notNull(),
  sourceId: integer("source_id").references(() => sources.id, { onDelete: "set null" }),
  createdAt: when("created_at").notNull().defaultNow(),
  usedAt: when("used_at"),
}, (t) => [uniqueIndex("keys_hash").on(t.hash), index("keys_company").on(t.companyId)]);

/** What a company has switched on for itself. No row means: nothing. */
export const prefs = pgTable("prefs", {
  companyId: integer("company_id").primaryKey().references(() => companies.id, { onDelete: "cascade" }),
  /** Photos and scans may go to the reading service. Off until a person agrees. */
  reader: boolean().notNull().default(false),
  readerSince: when("reader_since"),
  /** What the company does and what it works with today. LADO shows it the ways that fit. */
  work: jsonb().$type<string[]>().notNull().default([]),
  uses: jsonb().$type<string[]>().notNull().default([]),
  parts: jsonb().$type<Part[]>().notNull().default([]),
  /** Which weight is paid for, and how far off is still the same: kilograms, or hundredths of a percent of the load. The larger counts. */
  payBy: text("pay_by").$type<PayBy>().notNull().default("sent"),
  slack: integer().notNull().default(50),
  slackPct: integer("slack_pct").notNull().default(0),
  /** Up to this sum in cents an invoice without any difference gets its yes from LADO. 0: a person says every yes. */
  auto: integer().notNull().default(0),
  /** The last month that is closed, as 2027-01. */
  closedTo: text("closed_to"),
  chart: jsonb().$type<Account[]>().notNull().default([]),
  /** What our accounts are called in the accounting program of the company. The files for it use these numbers. */
  theirs: jsonb().$type<Record<string, string>>().notNull().default({}),
  /** The last invoice number of the program before LADO. The row goes on from it. */
  lastNo: text("last_no"),
});

/** A photo, a scan, a PDF or a letter that belongs to a load. */
export const papers = pgTable("papers", {
  id: serial().primaryKey(),
  companyId: company(),
  loadId: integer("load_id").references(() => loads.id, { onDelete: "set null" }),
  kind: text().$type<PaperKind>().notNull().default("other"),
  name: text().notNull(),
  type: text().notNull(),
  size: integer().notNull(),
  /** The same file given twice is one paper. */
  hash: text().notNull(),
  /** Words inside, when the file has any. They help to find the load. */
  words: text().notNull().default(""),
  found: jsonb().$type<Found>(),
  readAt: when("read_at"),
  trouble: text().$type<Trouble>(),
  /** false: a person still has to say which load it is, or which value is right. */
  settled: boolean().notNull().default(false),
  /** LADO put it to its load by the number on it. */
  alone: boolean().notNull().default(false),
  createdAt: when("created_at").notNull().defaultNow(),
}, (t) => [uniqueIndex("papers_once").on(t.companyId, t.hash), index("papers_load").on(t.loadId)]);

/** The file itself, apart from the rest, so that a list of papers does not carry them all. */
export const paperFiles = pgTable("paper_files", {
  paperId: integer("paper_id").primaryKey().references(() => papers.id, { onDelete: "cascade" }),
  bytes: bytea().notNull(),
});

/** Faults of LADO itself, each kind once a day. Of no company, and without anything a person typed. */
export const faults = pgTable("faults", {
  day: text().notNull(),
  place: text().notNull(),
  what: text().notNull(),
  n: integer().notNull().default(1),
  first: when("first").notNull().defaultNow(),
  last: when("last").notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.day, t.place, t.what] })]);

/** What was thrown away in the last thirty days, as it was. */
export const bin = pgTable("bin", {
  id: serial().primaryKey(),
  companyId: company(),
  what: text().$type<"paper" | "invoice">().notNull(),
  name: text().notNull(),
  who: text().notNull(),
  at: when("at").notNull().defaultNow(),
  row: jsonb().notNull(),
  bytes: bytea(),
}, (t) => [index("bin_company").on(t.companyId, t.at)]);

/** Every question to the reading service, counted before it is asked, because each one costs money. */
export const reads = pgTable("reads", {
  id: serial().primaryKey(),
  companyId: company(),
  paperId: integer("paper_id").references(() => papers.id, { onDelete: "set null" }),
  createdAt: when("created_at").notNull().defaultNow(),
}, (t) => [index("reads_day").on(t.companyId, t.createdAt)]);

/** The company's own rules: when one field has this value, an empty other field gets that value. */
export const rules = pgTable("rules", {
  id: serial().primaryKey(),
  companyId: company(),
  field: text().$type<FieldKey>().notNull(),
  value: text().notNull(),
  thenField: text("then_field").$type<FieldKey>().notNull(),
  thenValue: text("then_value").notNull(),
  used: integer().notNull().default(0),
  createdAt: when("created_at").notNull().defaultNow(),
}, (t) => [uniqueIndex("rules_once").on(t.companyId, t.field, t.value, t.thenField)]);

/* ---------- deals, money, stock ---------- */

export const deals = pgTable("deals", {
  id: serial().primaryKey(),
  companyId: company(),
  ref: text().notNull(),
  seller: text(), fromPlace: text("from_place"), fromCountry: text("from_country"),
  buyer: text(), toPlace: text("to_place"), toCountry: text("to_country"),
  material: text(), wasteCode: text("waste_code"),
  /** Agreed weight in kilograms, and prices in ten-thousandths of a euro: for a tonne, for a tonne, for one truck. */
  kg: integer(), buy: integer(), sell: integer(), haul: integer(),
  until: text(),
  step: text().$type<"wait" | "yes" | "done" | "no">().notNull().default("wait"),
  yesBy: text("yes_by"), yesAt: when("yes_at"),
  createdAt: when("created_at").notNull().defaultNow(),
}, (t) => [uniqueIndex("deals_once").on(t.companyId, t.ref)]);

export const invoices = pgTable("invoices", {
  id: serial().primaryKey(),
  companyId: company(),
  way: text().$type<Way>().notNull(),
  kind: text().$type<InvoiceKind>().notNull().default("goods"),
  number: text(), date: text(), due: text(),
  party: text(), code: text(), vatNo: text("vat_no"), iban: text(), reference: text(),
  /** The country and address of the buyer, on invoices we write. */
  country: text(), address: text(),
  currency: text().notNull().default("EUR"),
  /** Cents. */
  net: integer(), vat: integer(), total: integer(),
  step: text().$type<InvoiceStep>().notNull().default("wait"),
  /** Who said yes or no, when, and why not. "LADO" when the rule of the company did. */
  saidBy: text("said_by"), saidAt: when("said_at"), note: text(),
  /** Differences a person has looked at and accepted. */
  accepted: jsonb().$type<string[]>().notNull().default([]),
  /** How it came: read by the service, an e-invoice, words of a PDF, typed, or written by LADO. */
  source: text().$type<"service" | "file" | "words" | "hand" | "lado">().notNull(),
  paperId: integer("paper_id").references(() => papers.id, { onDelete: "set null" }),
  /** The credit note belongs to this invoice. */
  creditOf: integer("credit_of").references((): AnyPgColumn => invoices.id, { onDelete: "set null" }),
  /** The day it was put into a payment file. */
  orderedAt: when("ordered_at"),
  createdAt: when("created_at").notNull().defaultNow(),
}, (t) => [index("invoices_company").on(t.companyId, t.date), uniqueIndex("invoices_ours").on(t.companyId, t.number).where(sql`way = 'out'`)]);

export const invoiceLines = pgTable("invoice_lines", {
  id: serial().primaryKey(),
  invoiceId: integer("invoice_id").notNull().references(() => invoices.id, { onDelete: "cascade" }),
  no: integer().notNull(),
  text: text().notNull().default(""),
  /** Thousandths, ten-thousandths of a euro, cents, percent. */
  qty: integer(), unit: text().notNull().default("t"), price: integer(), net: integer().notNull(), rate: doublePrecision().notNull().default(0),
  tax: text().$type<Tax>().notNull().default("home"),
  loadId: integer("load_id").references(() => loads.id, { onDelete: "set null" }),
  account: text(),
}, (t) => [index("invoice_lines_of").on(t.invoiceId), index("invoice_lines_load").on(t.loadId)]);

/** Rows of bank statements. */
export const bankRows = pgTable("bank_rows", {
  id: serial().primaryKey(),
  companyId: company(),
  key: text().notNull(),
  date: text().notNull(),
  /** Cents; plus came in, minus went out. */
  amount: integer().notNull(),
  currency: text().notNull().default("EUR"),
  own: text(), party: text(), iban: text(), reference: text(), text: text().notNull().default(""), e2e: text(),
  /** The account in the books, when it was not for an invoice. */
  account: text(),
  createdAt: when("created_at").notNull().defaultNow(),
}, (t) => [uniqueIndex("bank_rows_once").on(t.companyId, t.key)]);

export const pays = pgTable("pays", {
  id: serial().primaryKey(),
  companyId: company(),
  rowId: integer("row_id").notNull().references(() => bankRows.id, { onDelete: "cascade" }),
  invoiceId: integer("invoice_id").notNull().references(() => invoices.id, { onDelete: "cascade" }),
  amount: integer().notNull(),
}, (t) => [uniqueIndex("pays_once").on(t.rowId, t.invoiceId), index("pays_invoice").on(t.invoiceId)]);

/** Entries a bookkeeper wrote by hand: opening balances, wages, wear. */
export const handEntries = pgTable("hand_entries", {
  id: serial().primaryKey(),
  companyId: company(),
  date: text().notNull(),
  text: text().notNull(),
  moves: jsonb().$type<Move[]>().notNull(),
  by: text().notNull(),
  createdAt: when("created_at").notNull().defaultNow(),
}, (t) => [index("hand_entries_company").on(t.companyId)]);

/** What somebody did with money: yes, no, a changed account, a closed month. Nothing here is ever changed or removed. */
export const moneyLog = pgTable("money_log", {
  id: serial().primaryKey(),
  companyId: company(),
  who: text().notNull(),
  what: text().notNull(),
  about: text().notNull().default(""),
  createdAt: when("created_at").notNull().defaultNow(),
}, (t) => [index("money_log_company").on(t.companyId)]);

/** A yard of our own and how much of each waste the permit allows there, in kilograms. */
export const yards = pgTable("yards", {
  id: serial().primaryKey(),
  companyId: company(),
  name: text().notNull(),
  place: text().notNull(),
  limits: jsonb().$type<Record<string, number>>().notNull().default({}),
}, (t) => [index("yards_company").on(t.companyId)]);

/** What changes the stock without a truck: a count, sorting, drying, loss. Trucks change it by themselves. */
export const stockMoves = pgTable("stock_moves", {
  id: serial().primaryKey(),
  companyId: company(),
  yardId: integer("yard_id").notNull().references(() => yards.id, { onDelete: "cascade" }),
  date: text().notNull(),
  wasteCode: text("waste_code").notNull(),
  kg: integer().notNull(),
  why: text().$type<"count" | "sort" | "loss">().notNull(),
  createdAt: when("created_at").notNull().defaultNow(),
}, (t) => [index("stock_moves_yard").on(t.yardId)]);
