import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import { isFull, leftOfLoad, leftPerTonne, pilesOf, placeOf } from "@/core/board";
import { driverToken, readToken } from "@/core/driver";
import { readTable } from "@/core/read";
import { arrive, board, countYard, dropPlanned, getDeal, hasInvoice, linkNoOf, loadOfLink, planLoads, saveDeal, saveYard, setLimit, sortWaste, stepDeal, stock, takeLinkBack } from "@/db/deals";
import { emptyInvoice, emptyLine } from "@/core/invoice";
import { loadsForMoney, takeInvoice } from "@/db/money";
import { open, type Db } from "@/db/open";
import { addPaper, savePrefs } from "@/db/papers";
import { changes, loads } from "@/db/schema";
import { things } from "@/db/today";
import { addLoad, finishImport, getImport, listLoads, saveLoad, startImport } from "@/db/work";

let db: Db;
const US = 1, THEM = 2, ME = "ann@example.com", NAME = "Näidis OÜ";
const day = (n = 0) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const DEAL = { ref: "2701", material: "LDPE", wasteCode: "15 01 02", kg: "200", until: day(80), seller: "Pakend OÜ", fromPlace: "Tartu", buyer: "Paraugs SIA", toPlace: "Rīga", buy: "210", sell: "305,00", haul: "640" };
beforeAll(async () => { db = await open("memory"); });
beforeEach(async () => { await db.execute(sql`truncate loads, parties, invoices, papers, prefs, yards, deals, money_log, sources, imports restart identity cascade`); });
const deal = async () => { const r = await saveDeal(db, US, null, DEAL, ME); if ("bad" in r) throw new Error(r.bad.join()); await stepDeal(db, US, r.id, "yes", ME); return r.id; };

describe("the board and the yard follow from the loads", () => {
  const l = (x: object) => ({ date: "2027-01-10", truck: "1 A", planned: false, arrived: null, ...x });
  it("knows where a truck is", () => {
    expect(placeOf(l({ planned: true, truck: null }), false, "2027-01-10")).toBe("needs"); expect(placeOf(l({ planned: true }), false, "2027-01-10")).toBe("found"); expect(placeOf(l({}), false, "2027-01-12")).toBe("road");
    expect(placeOf(l({ arrived: "2027-01-11" }), false, "2027-01-11")).toBe("paper"); expect(placeOf(l({}), false, "2027-01-20")).toBe("paper"); expect(placeOf(l({}), true, "2027-01-20")).toBeNull(); expect(placeOf(l({}), false, "2027-05-20")).toBeNull();
  });
  it("reckons what is left", () => { expect(leftPerTonne({ buy: 2100000, sell: 3050000, haul: 6400000 })).toBe(659100); expect(leftOfLoad({ buy: 2100000, sell: 3050000, haul: 6400000 }, 22000)).toBe(145000); expect(leftPerTonne({ buy: null, sell: 1, haul: 1 })).toBeNull(); });
  it("counts a yard from loads in and out", () => {
    const x = (o: object) => ({ sender: null, receiver: null, fromPlace: null, toPlace: null, wasteCode: "150101", kg: 20000, date: null, material: "Cardboard", ...o });
    const [p] = pilesOf({ place: "Tartu", limits: { "150101": 50000 } }, NAME, [x({ toPlace: "TARTU", there: 19500 }), x({ toPlace: "Tartu", receiver: "Teine OÜ" }), x({ fromPlace: "Tartu", sender: "näidis oü", kg: 5000 }), x({ fromPlace: "Tartu", toPlace: "Tartu" })], [{ wasteCode: "150101", kg: 20000 }]);
    expect(p).toMatchObject({ kg: 34500, came: 19500, left: 5000, trucks: 0, material: "Cardboard" }); expect(isFull(p)).toBe(true);
  });
});

describe("the link for a driver", () => {
  it("opens its own load, for a while, and cannot be changed", () => {
    const t = driverToken("s", 1, 5128, 0, 0); expect(t.length).toBeLessThan(45); expect(readToken("s", t, 0)).toEqual({ companyId: 1, loadId: 5128, no: 0 });
    expect(readToken("x", t, 0)).toBeNull(); expect(readToken("s", t.replace(/^1-/, "2-"), 0)).toBeNull(); expect(readToken("s", t, 46 * 86_400_000)).toBeNull(); expect(readToken("s", "nonsense", 0)).toBeNull();
  });
});

describe("deals", () => {
  it("are kept clean and belong to one company", async () => {
    const id = await deal(); expect(await getDeal(db, US, id)).toMatchObject({ ref: "2701", kg: 200000, buy: 2100000, sell: 3050000, wasteCode: "150102", toCountry: "LV", step: "yes", yesBy: ME }); expect(await getDeal(db, THEM, id)).toBeNull(); expect(await stepDeal(db, THEM, id, "no", ME)).toBe(false);
    expect(await saveDeal(db, US, null, { ref: "2701" }, ME)).toEqual({ bad: ["ref"] }); expect(await saveDeal(db, US, null, { buy: "cheap" }, ME)).toEqual({ bad: ["buy"] }); expect(await getDeal(db, US, ((await saveDeal(db, US, null, { material: "Glass" }, ME)) as { id: number }).id)).toMatchObject({ ref: "2702", step: "wait" });
  });
  it("give their prices to loads with the same number, and old loads keep old prices", async () => {
    const id = await deal(), l = (await addLoad(db, US, { ref: "2701", date: day(-1), kg: "22000" })) as { id: number };
    expect((await loadsForMoney(db, US))[0].agreed).toEqual({ buy: 2100000, sell: 3050000, haul: 6400000 });
    await saveDeal(db, US, id, { sell: "320" }, ME); expect(await getDeal(db, US, id)).toMatchObject({ step: "wait", sell: 3200000 }); expect((await loadsForMoney(db, US)).find((x) => x.id === l.id)?.agreed.sell).toBe(3050000);
    await stepDeal(db, US, id, "yes", ME); await saveDeal(db, US, id, { until: day(9) }, ME); expect((await getDeal(db, US, id))?.step).toBe("yes");
  });
  it("plan trucks that ask nothing until they are loaded", async () => {
    const id = await deal(); expect(await planLoads(db, US, id, [day(1), day(2), "x"])).toBe(2); expect(await listLoads(db, US)).toEqual([]);
    const [a, b] = await board(db, US); expect([a.place, b.place]).toEqual(["needs", "needs"]); expect(a.load.registers).toEqual([]);
    await saveLoad(db, US, a.load.id, { truck: "412 BKT", carrier: "Vedu OÜ" }); expect((await board(db, US))[0].place).toBe("found");
    await saveLoad(db, US, a.load.id, { kg: "21 900" }); expect((await listLoads(db, US)).map((l) => l.kg)).toEqual([21900]); expect(await dropPlanned(db, US, a.load.id)); expect(await listLoads(db, US)).toHaveLength(1); await dropPlanned(db, US, b.load.id); expect(await listLoads(db, US, true)).toHaveLength(1);
  });
  it("are met by the row of a table with the same number", async () => {
    const id = await deal(); await planLoads(db, US, id, [day(1)]);
    const t = await readTable("a.csv", new TextEncoder().encode(`Loading date;Order;Weight kg;Truck\n${day(0)};2701;21900;412 BKT\n`)); if (typeof t === "string") throw new Error(t);
    const f = await startImport(db, US, "a.csv", t), c = await finishImport(db, US, f, (await getImport(db, US, f))!.matches.map((m) => m.field)); expect(c).toMatchObject({ added: 0, known: 1 });
    expect(await listLoads(db, US)).toMatchObject([{ date: day(0), kg: 21900, truck: "412 BKT", dealId: id, planned: false }]);
  });
});

describe("what a driver's link may do", () => {
  const link = async (id: number, no?: number) => loadOfLink(db, readToken("s", driverToken("s", US, id, no ?? (await linkNoOf(db, US, id))!)));
  it("stops when the office takes it back, and a new one works", async () => {
    const { id } = (await addLoad(db, US, { ref: "1", date: day(), kg: "22000" })) as { id: number };
    expect((await link(id))?.id).toBe(id); await takeLinkBack(db, THEM, id); expect(await link(id)).not.toBeNull();
    await takeLinkBack(db, US, id); expect(await link(id, 0)).toBeNull(); expect((await link(id))?.id).toBe(id); expect(await linkNoOf(db, THEM, id)).toBeNull();
    expect(await loadOfLink(db, readToken("s", driverToken("s", THEM, id, 1)))).toBeNull();
  });
  it("stops two weeks after the arrival", async () => {
    const { id } = (await addLoad(db, US, { ref: "1", date: day(-20), kg: "22000" })) as { id: number };
    await arrive(db, US, id, day(-10)); expect(await link(id)).not.toBeNull(); await arrive(db, US, id, day(-16)); expect(await link(id)).toBeNull();
  });
  it("leaves a trace of every weight, and ends with the invoice", async () => {
    const { id } = (await addLoad(db, US, { ref: "1", date: day(-1), kg: "22000" })) as { id: number };
    await arrive(db, US, id, day(), 21950, "driver"); await arrive(db, US, id, day(), 21950, "driver"); await arrive(db, US, id, day(), 21000, "driver");
    expect((await db.select().from(changes).where(eq(changes.loadId, id)).orderBy(changes.id)).filter((c) => c.field === "there").map((c) => [c.before, c.after, c.by])).toEqual([[null, "21950", "driver"], ["21950", "21000", "driver"]]);
    expect(await hasInvoice(db, US, id)).toBe(false);
    await takeInvoice(db, US, { ...emptyInvoice(), party: "Pakend OÜ", number: "1", date: day(), lines: [{ ...emptyLine(), net: 100, loadId: id }], net: 100, vat: 0, total: 100 }, { source: "hand" });
    expect(await hasInvoice(db, US, id)).toBe(true); expect(await hasInvoice(db, THEM, id)).toBe(false);
  });
});

describe("arrival, yards, today", () => {
  it("waits for the paper after the arrival", async () => {
    const l = (await addLoad(db, US, { ref: "1", date: day(-1), kg: "22000", truck: "1" })) as { id: number }; expect((await board(db, US))[0].place).toBe("road");
    await arrive(db, US, l.id, day(), 21950); expect((await board(db, US))[0]).toMatchObject({ place: "paper", load: { there: 21950 } }); await arrive(db, THEM, l.id, day(-5)); expect((await board(db, US))[0].load.arrived).toBe(day());
    await addPaper(db, US, { name: "cmr.jpg", type: "image/jpeg", bytes: new Uint8Array([1, 2]), kind: "note", loadId: l.id }); expect(await board(db, US)).toEqual([]);
  });
  it("keeps a yard right by counting and sorting", async () => {
    const y = (await saveYard(db, US, null, { name: "", place: "Tartu" }))!; expect(await setLimit(db, US, y, "15 01 06", "100")).toBe(true); expect(await setLimit(db, THEM, y, "15 01 06", "1")).toBe(false); expect(await setLimit(db, US, y, "15 01 06", "x")).toBe(false);
    await addLoad(db, US, { ref: "1", date: day(-1), kg: "22000", wasteCode: "150106", toPlace: "Tartu", receiver: NAME });
    const piles = async () => Object.fromEntries((await stock(db, US, NAME))[0].piles.map((p) => [p.code, p.kg])); expect(await piles()).toEqual({ "150106": 22000 });
    expect(await countYard(db, US, NAME, y, "150106", "21,5", ME)).toBe(-500); expect(await sortWaste(db, US, NAME, y, "150106", "30", [], ME)).toBe("more"); expect(await sortWaste(db, US, NAME, y, "150106", "20", [{ code: "191204", tonnes: "12" }, { code: "191201", tonnes: "7" }], ME)).toBeNull();
    expect(await piles()).toEqual({ "150106": 1500, "191201": 7000, "191204": 12000 }); expect(await countYard(db, THEM, "x", y, "150106", "1", ME)).toBeNull();
  });
  it("says what waits today, only for the parts that are on", async () => {
    const parts = ["trucks", "deals", "invoices", "books", "stock"] as const; await savePrefs(db, US, { parts: [...parts] });
    const id = await deal(); await planLoads(db, US, id, [day(1)]); await saveDeal(db, US, null, { material: "Glass" }, ME); await addLoad(db, US, { ref: "9", date: day(-10), kg: "1000", buyer: "x" } as never);
    const all = await listLoads(db, US), see = { loads: true, approve: true, money: true }, got = await things(db, { id: US, name: NAME }, all, 0, { ...see, parts: [...parts] });
    expect(got.list.map((t) => t.key)).toEqual(["questions", "deals", "trucks", "back"]); expect(got.list.find((t) => t.key === "trucks")).toMatchObject({ n: 1, days: 1, first: true }); expect(got.places).toMatchObject({ needs: 1, paper: 1 });
    expect((await things(db, { id: US, name: NAME }, all, 2, { ...see, parts: [] })).list.map((t) => t.key)).toEqual(["questions", "papers"]); expect((await things(db, { id: US, name: NAME }, all, 2, { parts: [], loads: false, approve: false, money: false })).list).toEqual([]);
  });
  it("counts loads for one company only", async () => { await addLoad(db, THEM, { ref: "9", date: day(-1), kg: "1000" }); expect((await db.select().from(loads).where(eq(loads.companyId, US)))).toEqual([]); expect(await board(db, US)).toEqual([]); });
});
