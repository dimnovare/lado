import { describe, expect, it } from "vitest";
import { plainFault } from "@/core/fault";

describe("what is written down about a fault", () => {
  it("keeps the kind and the code, not what somebody typed", () => {
    expect(plainFault(Object.assign(new Error('Failed query: insert into "user" values ($1)\nparams: ann@example.com,Ann'), { cause: { code: "23505" } }))).toBe("Error: 23505: Failed query");
    expect(plainFault(new TypeError("Cannot read properties of undefined (reading 'kg')"))).toBe("TypeError: Cannot read properties of undefined …");
    const s = plainFault(new Error('no letter to ann@example.com, load "Ann OÜ" 26-0412 EE382200221020145685 of 22480 kg')); for (const x of ["ann@", "Ann OÜ", "0412", "2200", "22480"]) expect(s).not.toContain(x);
  });
  it("takes anything that was thrown", () => { expect(plainFault("fetch failed")).toBe("Error: fetch failed"); for (const x of [null, undefined, 5, {}]) expect(plainFault(x)).toBe("Error"); });
});
