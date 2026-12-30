import { describe, expect, it } from "vitest";
import { clean, cleanCode, cleanDate, cleanKg, unitIn } from "@/core/clean";
import { emptyLoad, type LoadValues } from "@/core/fields";
import { findTable, matchColumns } from "@/core/match";
import { countryOf, countryOfPlace } from "@/core/places";
import { missingFor, questionsFor, suggest } from "@/core/check";
import { pakisYear, registersFor } from "@/core/registers";

const load = (v: Partial<LoadValues>): LoadValues => ({ ...emptyLoad(), ...v });

describe("dates", () => {
  it.each([
    ["12.01.2027", "2027-01-12"], ["2027-01-12", "2027-01-12"], ["12/01/27", "2027-01-12"], ["01/13/2027", "2027-01-13"],
    ["12. jaan 2027", "2027-01-12"], ["3 märts 2027", "2027-03-03"], ["12 января 2027", "2027-01-12"], ["5 мая 2027", "2027-05-05"], ["7. jūnijs 2027", "2027-06-07"],
    [new Date(Date.UTC(2027, 0, 12)), "2027-01-12"], [46399, "2027-01-12"], ["12.01.2027 14:30", "2027-01-12"],
  ])("%s", (raw, want) => expect(cleanDate(raw)).toBe(want));
  it.each(["31.02.2027", "tomorrow", "12.01", "", 12, "99.99.2027"])("does not guess %s", (raw) => expect(cleanDate(raw)).toBeNull());
});

describe("weights", () => {
  it.each([
    ["24 350", null, 24350], ["24,35 t", null, 24350], ["24.350,00", null, 24350], ["24,350.5", "kg", 24351], [24.35, null, 24350], [24350, null, 24350],
    ["24.350", "t", 24350], ["24.350", "kg", 24350], ["24.350", null, 24350], ["8 460 kg", null, 8460], ["19,6", "t", 19600], ["18.29", "t", 18290], ["850", "kg", 850], [90, "kg", 90], ["1.234.567", "kg", 1234567],
  ] as const)("%s %s", (raw, unit, want) => expect(cleanKg(raw, unit)).toBe(want));
  it.each(["", "abc", "-5", 0, "12 pallets"])("does not guess %s", (raw) => expect(cleanKg(raw)).toBeNull());
  it("reads the unit in a heading", () => { expect(unitIn("Netto, t")).toBe("t"); expect(unitIn("Weight (kg)")).toBe("kg"); expect(unitIn("Вес, т")).toBe("t"); expect(unitIn("Netto")).toBeNull(); });
});

describe("waste codes", () => {
  it.each([["15 01 01", "150101"], ["150102", "150102"], ["17 04 09*", "170409*"], [30308, "030308"], ["19.12.01", "191201"]])("%s", (raw, want) => expect(cleanCode(raw)).toBe(want));
  it.each(["1501", "210101", "150100", "paper", 1])("refuses %s", (raw) => expect(cleanCode(raw)).toBeNull());
});

describe("countries", () => {
  it("knows names in many languages", () => { for (const n of ["Estonia", "Eesti", "Эстония", "EE", "Igaunija"]) expect(countryOf(n)).toBe("EE"); expect(countryOf("United Kingdom")).toBe("GB"); expect(countryOf("Läti")).toBe("LV"); });
  it("knows towns, also inside an address", () => { expect(countryOfPlace("TLN")).toBe("EE"); expect(countryOfPlace("Rīga, Ganību dambis 5")).toBe("LV"); expect(countryOfPlace("Йыхви")).toBe("EE"); expect(countryOfPlace("Warszawa")).toBe("PL"); });
  it("says nothing when unsure", () => { expect(countryOfPlace("Uus tn 5")).toBeNull(); expect(countryOfPlace("Tallinn - Riga")).toBeNull(); expect(countryOfPlace("Warehouse 2 in port")).toBeNull(); });
});

describe("columns", () => {
  it("finds headings under a title and drops empty columns", () => {
    const t = findTable([["Loads of January", null], [], ["Loading date", "Truck No", null, "Netto"], ["12.01.2027", "412 BKT", null, "24,35"], [null, null, null, null]])!;
    expect(t.headers).toEqual(["Loading date", "Truck No", "Netto"]); expect(t.rows).toHaveLength(1);
  });
  it("understands four languages", () => {
    const f = (h: string[]) => matchColumns({ headers: h, rows: [] }).map((m) => m.field);
    expect(f(["Loading date", "Netto, t", "Truck No", "Place of loading", "Waste code"])).toEqual(["date", "kg", "truck", "fromPlace", "wasteCode"]);
    expect(f(["Дата погрузки", "Вес нетто (кг)", "Номер машины", "Откуда", "Куда", "Код отходов"])).toEqual(["date", "kg", "truck", "fromPlace", "toPlace", "wasteCode"]);
    expect(f(["Kuupäev", "Neto", "Auto", "Jäätmekood", "Vedaja", "Saaja"])).toEqual(["date", "kg", "truck", "wasteCode", "carrier", "receiver"]);
    expect(f(["Datums", "Svars, t", "Auto Nr.", "Uz", "Saņēmējs"])).toEqual(["date", "kg", "truck", "toPlace", "receiver"]);
  });
  it("uses each field once and prefers the exact heading", () => {
    const m = matchColumns({ headers: ["Date", "Loading date", "Invoice sent"], rows: [] });
    expect(m).toEqual([{ field: null, how: null }, { field: "date", how: "sure" }, { field: null, how: null }]);
  });
  it("asks when it recognises only the content", () => {
    expect(matchColumns({ headers: ["Kood X"], rows: [["15 01 01"], ["15 01 02"], ["19 12 01"]] })[0]).toEqual({ field: "wasteCode", how: "maybe" });
  });
  it("remembers what a person said", () => {
    const m = matchColumns({ headers: ["Col A", "Netto"], rows: [] }, { "col a": "truck", netto: "skip" });
    expect(m).toEqual([{ field: "truck", how: "remembered" }, { field: null, how: "remembered" }]);
  });
});

describe("registers", () => {
  const at = (date: string, fromCountry: string, toCountry: string, more = {}) => registersFor(load({ date, fromCountry, toCountry, ...more }));
  it("inside Estonia: PISTRIK, from 2027", () => { expect(at("2027-01-12", "EE", "EE")).toEqual(["PISTRIK"]); expect(at("2026-12-31", "EE", "EE")).toEqual([]); });
  it("across the border: KOTKAS, and APUS when Latvia is involved", () => { expect(at("2027-01-12", "EE", "LV")).toEqual(["KOTKAS", "APUS"]); expect(at("2027-01-12", "EE", "PL")).toEqual(["KOTKAS"]); expect(at("2027-01-12", "LV", "LV")).toEqual(["APUS"]); });
  it("DIWASS replaces KOTKAS inside the EU from September 2027", () => { expect(at("2027-08-31", "EE", "LV")).toEqual(["KOTKAS", "APUS"]); expect(at("2027-09-01", "EE", "LV")).toEqual(["APUS", "DIWASS"]); expect(at("2027-09-01", "EE", "TR")).toEqual(["KOTKAS"]); expect(at("2027-09-01", "LV", "LT")).toEqual(["APUS", "DIWASS"]); });
  it("says nothing without the route", () => expect(registersFor(load({ date: "2027-01-12", fromCountry: "EE" }))).toEqual([]));
  it("collects packaging for PAKIS by year", () => { expect(pakisYear(load({ date: "2027-01-12", fromCountry: "EE", toCountry: "PL", wasteCode: "150101" }))).toBe(2027); expect(pakisYear(load({ date: "2027-01-12", fromCountry: "EE", toCountry: "PL", wasteCode: "191201" }))).toBeNull(); });
});

describe("questions", () => {
  const full = load({ date: "2027-01-12", sender: "A", fromPlace: "Tallinn", fromCountry: "EE", receiver: "B", toPlace: "Riga", toCountry: "LV", material: "Film", wasteCode: "150102", kg: 21000, carrier: "C", truck: "412 BKT" });
  it("asks nothing when all is there", () => expect(questionsFor(full)).toEqual([]));
  it("asks for the route first", () => expect(questionsFor({ ...full, truck: null, toCountry: null }).map((q) => q.field)).toEqual(["toCountry"]));
  it("asks only for what the register of this load needs", () => {
    expect(questionsFor({ ...full, material: null }).map((q) => q.field)).toEqual(["material"]);
    expect(questionsFor({ ...full, material: null, toCountry: "EE" })).toEqual([]);
    expect(missingFor("APUS", { ...full, truck: null })).toEqual(["truck"]); expect(missingFor("KOTKAS", { ...full, truck: null })).toEqual([]);
  });
  it("asks about a weight no truck carries until a person confirms it", () => { const q = questionsFor({ ...full, kg: 243500 }); expect(q).toEqual([{ field: "kg", why: "heavy" }]); expect(questionsFor({ ...full, kg: 243500 }, ["kg"])).toEqual([]); expect(suggest(q[0], { ...full, kg: 243500 }, [])?.value).toBe(24350); });
  it("suggests what earlier loads agree on", () => {
    const q = { field: "wasteCode", why: "missing" } as const, now = { ...full, wasteCode: null };
    expect(suggest(q, now, [full])).toBeNull();
    expect(suggest(q, now, [full, full, full])).toEqual({ value: "150102", reason: { key: "same", by: ["material", "sender"], n: 3, of: 3 } });
    expect(suggest(q, now, [full, { ...full, wasteCode: "150101" }, full, { ...full, wasteCode: "150101" }])).toBeNull();
  });
});

it("clean goes by the kind of field", () => { expect(clean("truck", " 412  bkt ")).toBe("412 BKT"); expect(clean("toCountry", "Läti")).toBe("LV"); expect(clean("sender", "")).toBeNull(); });
