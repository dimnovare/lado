import { describe, expect, it } from "vitest";
import { cleanInvoice, toTyped, typedLine } from "@/core/invoice-form";
import { INSIDE, monthly, MONTHLY } from "@/core/plans";
import { driverToken, readToken } from "@/core/driver";
import { vatSums } from "@/core/vat";

const head = { party: "Näidis OÜ", code: "10000001", vatNo: "ee100000010", address: "", country: "EE", number: "A-1", date: "05.12.2026", due: "19.12.2026", iban: "", reference: "", net: "", vat: "", total: "" };

describe("an invoice typed by hand", () => {
  it("reckons what was not typed", () => {
    const { data, bad } = cleanInvoice("in", { kind: "goods", head, lines: [typedLine({ text: "Cardboard", qty: "22,48", price: "85,50", rate: "24" })] });
    expect(bad).toEqual([]); expect(data).toMatchObject({ vatNo: "EE100000010", date: "2026-12-05", net: 192204, vat: 46129, total: 238333 }); expect(data.lines[0]).toMatchObject({ qty: 22480, price: 855000 });
  });
  it("names the place it does not understand and guesses nothing", () => {
    const { bad } = cleanInvoice("in", { kind: "goods", head: { ...head, date: "soon", iban: "EE00" }, lines: [typedLine({ text: "Cardboard", qty: "a lot", price: "85" })] });
    expect(bad.sort()).toEqual(["0.qty", "date", "iban"]);
  });
  it("leaves out empty lines and survives nonsense", () => {
    expect(cleanInvoice("out", { kind: "goods", head, lines: [typedLine(), typedLine()] }).data.lines).toEqual([]);
    for (const raw of [null, 5, "x", { lines: 7 }, { head: [], lines: [null, 3, { qty: {} }] }]) expect(() => cleanInvoice("in", raw)).not.toThrow();
  });
  it("comes back the same after saving", () => {
    const one = cleanInvoice("in", { kind: "goods", head, lines: [typedLine({ text: "Film", qty: "18.55", price: "210", rate: "24" }), typedLine({ text: "Metal", net: "100", tax: "reverse" })] }).data, two = cleanInvoice("in", toTyped(one));
    expect(two.bad).toEqual([]); expect(two.data).toEqual(one);
  });
});

describe("VAT of a month", () => {
  const line = (net: number, rate: number, tax: "home" | "eu" | "reverse" = "home") => ({ text: "", qty: null, unit: "t" as const, price: null, net, rate, tax, loadId: null, account: null });
  const inv = (way: "in" | "out", lines: ReturnType<typeof line>[]) => { const net = lines.reduce((n, l) => n + l.net, 0), vat = lines.reduce((n, l) => n + Math.round((l.net * l.rate) / 100), 0); return { way, kind: "goods", party: "P", code: null, vatNo: null, number: "1", date: "2026-12-05", due: null, iban: null, reference: null, currency: "EUR", net, vat, total: net + vat, lines }; };
  it("own VAT is owed and taken back at once", () => {
    const only = vatSums([inv("in", [line(100000, 0, "reverse")])] as never, "EE"); expect(only.own).toBe(24000); expect(only.back).toBe(24000); expect(only.pay).toBe(0);
  });
  it("sales less purchases", () => { const s = vatSums([inv("out", [line(100000, 24)]), inv("in", [line(50000, 24)])] as never, "EE"); expect(s).toMatchObject({ back: 12000, pay: 12000 }); expect(s.rows).toEqual([{ rate: 24, net: 100000, vat: 24000 }]); });
});

describe("prices", () => {
  it("registers are always in, books bring invoices", () => { expect(monthly([])).toBe(MONTHLY.registers); expect(monthly(["books"])).toBe(monthly(["registers", "invoices", "books"])); });
  it("more loads and papers cost in whole steps", () => { expect(monthly([], INSIDE.loads + 1)).toBe(MONTHLY.registers + 50); expect(monthly([], 600, 700)).toBe(MONTHLY.registers + 50 + 24); });
});

describe("the driver's link", () => {
  const now = Date.UTC(2026, 11, 30), link = driverToken("s", 7, 42, 3, now);
  it("opens its load", () => expect(readToken("s", link, now)).toEqual({ companyId: 7, loadId: 42, no: 3 }));
  it("does not open another load, another company or with another key", () => { const [body, sign] = link.split("."), [c, l, n, d] = body.split("-"); for (const t of [`${c}-17-${n}-${d}.${sign}`, `8-${l}-${n}-${d}.${sign}`, `${c}-${l}-4-${d}.${sign}`, `${c}-${l}-${n}-zzzz.${sign}`, body, "", `${link}x`]) expect(readToken("s", t, now)).toBeNull(); expect(readToken("t", link, now)).toBeNull(); });
  it("stops by itself", () => { expect(readToken("s", link, now + 44 * 86_400_000)).not.toBeNull(); expect(readToken("s", link, now + 47 * 86_400_000)).toBeNull(); });
});
