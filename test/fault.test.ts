import { describe, expect, it } from "vitest";
import { plainFault } from "@/core/fault";

describe("what is written down about a fault", () => {
  it("keeps the kind and the code, not what somebody typed", () => {
    expect(plainFault(Object.assign(new Error('Failed query: insert into "user" values ($1)\nparams: ann@example.com,Ann'), { cause: { code: "23505" } }))).toBe("Error: 23505: Failed query");
    expect(plainFault(new TypeError("Cannot read properties of undefined (reading 'kg')"))).toBe("TypeError: Cannot read properties of undefined …");
    const s = plainFault(new Error('no letter to ann@example.com, load "Ann OÜ" 26-0412 EE382200221020145685 of 22480 kg')); for (const x of ["ann@", "Ann OÜ", "0412", "2200", "22480"]) expect(s).not.toContain(x);
  });
  it("is quick with a very long line, and takes out a value that was cut in half", () => {
    const t = performance.now(); for (const [open, close] of [['"', '"'], ["'", "'"], ["`", "`"], ["(", ")"]]) expect(plainFault(new Error(`bad value ${open}${"Ann Smith ".repeat(30_000)}${close}`))).toMatch(/^Error: bad value …/);
    for (const c of ["a", "(", "&"]) expect(plainFault(new Error(c.repeat(300_000))).length).toBeLessThan(200); expect(performance.now() - t).toBeLessThan(1000);
    for (const open of ['"', "'", "`", "("]) expect(plainFault(new Error(`bad value ${open}${"Ann Smith ".repeat(300)}`))).not.toContain("Ann");
  });
  it("takes anything that was thrown", () => { expect(plainFault("fetch failed")).toBe("Error: fetch failed"); for (const x of [null, undefined, 5, {}]) expect(plainFault(x)).toBe("Error"); });
});
