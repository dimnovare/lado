import { describe, expect, it } from "vitest";
import { apart, finds, hayOf, marks, nearest, ways, weigh } from "@/core/find";

describe("finding by typed words", () => {
  it("finds a place written with its accents, without them, in Russian and on the wrong keyboard", () => {
    for (const typed of ["Rīga", "riga", "RIGA", "Рига", "рига", "кшпф"]) expect(finds(typed)("Rīga, Latvia"), typed).toBe(true);
    for (const typed of ["бумага", ",evfuf", "bumaga"]) expect(finds(typed)("Бумага"), typed).toBe(true);
    expect(finds("tartu")("Rīga")).toBe(false);
  });
  it("wants every word, in any order, and takes numbers and dates as people write them", () => {
    expect(finds("riga 1042")("1042", "Rīga")).toBe(true); expect(finds("riga 1043")("1042", "Rīga")).toBe(false);
    expect(finds("12.01.2027")("12.01.2027")).toBe(true); expect(finds("")("anything")).toBe(true); expect(finds(" , ")("anything")).toBe(true);
  });
  it("puts the beginning of a word before its middle", () => { expect(weigh(hayOf("Paide"), ways("pai"))).toBeGreaterThan(weigh(hayOf("Nopaide"), ways("pai"))); });
  it("knows the nearest real words, but does not make up any", () => {
    const names = ["Rīga", "Tartu", "Metsa Paber OÜ", "Kartong"];
    expect(nearest("tarut", names)).toBe("Tartu"); expect(nearest("rigga", names)).toBe("Rīga"); expect(nearest("metsa papper", names)).toBe("metsa Paber"); expect(nearest("Тарту", names)).toBeNull();
    expect(nearest("xyzxyz", names)).toBeNull(); expect(nearest("12", names)).toBeNull(); expect(nearest("", names)).toBeNull();
  });
  it("counts changed letters up to a limit", () => { expect(apart("riga", "riga", 2)).toBe(0); expect(apart("rigga", "riga", 2)).toBe(1); expect(apart("abc", "xyz", 2)).toBe(3); });
  it("marks what was meant and loses no letter", () => {
    const m = marks("Tallinn, Rīga", "рига"); expect(m.map((x) => x.text).join("")).toBe("Tallinn, Rīga"); expect(m.filter((x) => x.on).map((x) => x.text)).toEqual(["Rīga"]);
    expect(marks("Šiauliai ß test", "test").filter((x) => x.on).map((x) => x.text)).toEqual(["test"]); expect(marks("abc", "")).toEqual([{ text: "abc", on: false }]);
  });
});
