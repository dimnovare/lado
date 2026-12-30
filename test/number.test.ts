import { describe, expect, it } from "vitest";
import { goodLast, nextNumber } from "@/core/number";

describe("numbers of our own invoices", () => {
  it("start with the year and 0001, and start again in a new year", () => {
    expect(nextNumber(null, "2026", [])).toBe("20260001"); expect(nextNumber(null, "2026", ["20260001", "20260009", null, "X-5"])).toBe("20260010"); expect(nextNumber(null, "2027", ["20260009"])).toBe("20270001"); expect(nextNumber(null, "2026", ["20269999"])).toBe("202610000");
  });
  it("go on from another program in the same shape", () => {
    expect(nextNumber("1254", "2027", [])).toBe("1255"); expect(nextNumber("1254", "2027", ["1255", "1256"])).toBe("1257"); expect(nextNumber("GF 0099", "2027", [])).toBe("GF 0100"); expect(nextNumber("26-0412", "2027", [])).toBe("26-0413"); expect(nextNumber("999", "2027", [])).toBe("1000");
  });
  it("follow the calendar when a year stands inside", () => {
    expect(nextNumber("AB-2026-0412", "2026", [])).toBe("AB-2026-0413"); expect(nextNumber("AB-2026-0412", "2027", ["AB-2026-0413"])).toBe("AB-2027-0001"); expect(nextNumber("20260412", "2026", [])).toBe("20260413"); expect(nextNumber("20260412", "2027", ["20270001"])).toBe("20270002"); expect(nextNumber("2027/7", "2027", [])).toBe("2027/8");
  });
  it("do not take a plain running number for a year", () => { expect(nextNumber("2031", "2027", [])).toBe("2032"); expect(nextNumber("20261", "2027", [])).toBe("20262"); });
  it("never give a number that is used", () => { expect(nextNumber("7", "2027", ["8", "9"])).toBe("10"); expect(nextNumber("20260000", "2026", ["20260001"])).toBe("20260002"); });
  it("refuse what does not end with a number", () => { for (const bad of ["ABC", "12a", "", "-5", "1; drop", "x".repeat(31) + "1"]) expect(goodLast(bad)).toBe(false); for (const ok of ["1254", "AB-2026-0412", "АБ/77", "26.001"]) expect(goodLast(ok)).toBe(true); });
});
