import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { partyKey } from "@/core/cards";
import { hold } from "@/core/invoice-form";
import { allowed, cleanPct, cleanSlackKg, offOf, showPct, slackFor, type Slacks } from "@/core/slack";
import { arrive } from "@/db/deals";
import { moneyBook } from "@/db/money";
import { open, type Db } from "@/db/open";
import { savePrefs } from "@/db/papers";
import { changes, moneyLog, parties } from "@/db/schema";
import { leaveOff, listOwnSlacks, offLoads, saveSlack, slacksOf } from "@/db/slack";
import { things } from "@/db/today";
import { addLoad, listLoads } from "@/db/work";
import { emptyLine } from "@/core/invoice";

vi.mock("server-only", () => ({}));
const all = (kg: number, pct: number, own: Slacks["own"] = new Map()): Slacks => ({ usual: { kg, pct }, own });
const load = (kg: number | null, there: number | null, more = {}) => ({ kg, there, offOk: null, planned: false, receiver: "Näidis Tehas OÜ", ...more });

describe("how far two weights may be apart", () => {
  it("takes the larger of kilograms and percent", () => {
    expect(allowed({ kg: 50, pct: 0 }, 22000)).toBe(50); expect(allowed({ kg: 50, pct: 50 }, 22000)).toBe(110); expect(allowed({ kg: 50, pct: 50 }, 2000)).toBe(50); expect(allowed({ kg: 0, pct: 0 }, 22000)).toBe(0);
  });
  it("reads what people type, and refuses what makes no sense", () => {
    expect(["0,5", "0.5 %", "1", "", "10", "0.25"].map(cleanPct)).toEqual([50, 50, 100, 0, 1000, 25]); expect(["10,1", "50", "-1", "x", "0.555", "1e1", "0x1"].map(cleanPct)).toEqual(Array(7).fill(null));
    expect(["50", "1 000", "80 kg", "", "5000"].map(cleanSlackKg)).toEqual([50, 1000, 80, 0, 5000]); expect(["5001", "-5", "1.5", "x"].map(cleanSlackKg)).toEqual(Array(4).fill(null));
    expect([showPct(50, "en"), showPct(50, "ru"), showPct(100, "en")]).toEqual(["0.5", "0,5", "1"]);
  });
  it("uses what was agreed with one company, however its name is written", () => {
    const s = all(50, 0, new Map([[partyKey("Näidis Tehas OÜ"), { kg: 200, pct: 0 }]]));
    expect(slackFor(s, null)).toEqual({ kg: 50, pct: 0 }); expect(slackFor(s, "Other OÜ")).toEqual({ kg: 50, pct: 0 }); expect(slackFor(s, "NÄIDIS TEHAS, OÜ")).toEqual({ kg: 200, pct: 0 });
  });
  it("asks only above the limit, both ways, and not for loads without two weights", () => {
    expect(offOf(load(22000, 21950), all(50, 0))).toBeNull(); expect(offOf(load(22000, 21949), all(50, 0))).toEqual({ differ: -51, limit: 50 }); expect(offOf(load(22000, 22100), all(50, 0))).toEqual({ differ: 100, limit: 50 });
    expect(offOf(load(22000, 21900), all(50, 50))).toBeNull();
    for (const l of [load(null, 21000), load(22000, null), load(22000, 21000, { planned: true }), load(22000, 21000, { offOk: -1000 })]) expect(offOf(l, all(50, 0))).toBeNull();
    expect(offOf(load(22000, 20900, { offOk: -1000 }), all(50, 0))).toEqual({ differ: -1100, limit: 50 });
  });
  it("shows an invoice line as right within the same limit", () => {
    const l = { ...emptyLine(), qty: 22100, unit: "t" as const, price: 950000, net: 209950, loadId: 1 }, held = { id: 1, ref: "1", kg: 22000, there: null, agreed: { buy: 950000, sell: null, haul: null } };
    const marks = (slack: { kg: number; pct: number }) => JSON.stringify(hold("goods", l, held as never, { payBy: "sent", slack }));
    expect(marks({ kg: 50, pct: 50 })).not.toBe(marks({ kg: 50, pct: 0 }));
  });
});

describe("the limits of a company and its loads", () => {
  const US = 1, THEM = 2, who = "ann@example.com", day = () => new Date().toISOString().slice(0, 10);
  let db: Db, id: number;
  beforeAll(async () => {
    db = await open("memory"); await savePrefs(db, US, { parts: ["trucks", "invoices"] });
    ({ id } = (await addLoad(db, US, { ref: "77", date: day(), kg: "22000", receiver: "Näidis Tehas OÜ", truck: "1" })) as { id: number }); await arrive(db, US, id, day(), 21850);
  }, 60_000);
  const off = async (c = US) => offLoads(await listLoads(db, c), await slacksOf(db, c));

  it("starts with 50 kg and finds the load", async () => { expect((await slacksOf(db, US)).usual).toEqual({ kg: 50, pct: 0 }); expect((await off()).map((o) => o.off)).toEqual([{ differ: -150, limit: 50 }]); });
  it("tells it on the first page, only where trucks are in use", async () => {
    const list = async (parts: ("trucks" | "invoices")[]) => (await things(db, { id: US, name: "Näidis OÜ" }, await listLoads(db, US), 0, { parts, loads: true, approve: true, money: true })).list.filter((o) => o.key === "weights");
    expect(await list(["trucks"])).toEqual([{ key: "weights", first: true, n: 1, less: 150 }]); expect(await list(["invoices"])).toEqual([]);
  });
  it("keeps an own limit for one company and writes down who set it", async () => {
    await saveSlack(db, US, "NÄIDIS TEHAS OÜ", { kg: 0, pct: 100 }, who); expect(await off()).toEqual([]); expect(await listOwnSlacks(db, US)).toEqual([{ name: expect.any(String), kg: 0, pct: 100 }]);
    expect((await moneyBook(db, US)).known.slacks.own.size).toBe(1); expect((await slacksOf(db, THEM)).own.size).toBe(0);
    await saveSlack(db, US, "Näidis Tehas OÜ", null, who); expect(await off()).toHaveLength(1); expect(await listOwnSlacks(db, US)).toEqual([]);
    expect((await db.select().from(parties).where(eq(parties.companyId, US))).length).toBeGreaterThan(0);
    expect((await db.select().from(moneyLog).where(eq(moneyLog.companyId, US))).filter((l) => l.what === "limit").map((l) => l.who)).toEqual([who, who]);
  });
  it("changes the usual limit", async () => { await saveSlack(db, US, null, { kg: 50, pct: 100 }, who); expect(await off()).toEqual([]); await saveSlack(db, US, null, { kg: 50, pct: 0 }, who); expect(await off()).toHaveLength(1); });
  it("stays quiet about a difference somebody left so, until a weight changes", async () => {
    await leaveOff(db, THEM, id); expect(await off()).toHaveLength(1);
    await leaveOff(db, US, id); await leaveOff(db, US, id); expect(await off()).toEqual([]);
    expect((await db.select().from(changes).where(eq(changes.loadId, id))).filter((c) => c.field === "there" && c.after === "confirmed")).toHaveLength(1);
    await arrive(db, US, id, day(), 21000); expect((await off()).map((o) => o.off.differ)).toEqual([-1000]);
  });
});
