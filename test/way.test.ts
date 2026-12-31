import { describe, expect, it } from "vitest";
import { around, idsOf, isInner, leafOf, stepsBack } from "@/core/way";

describe("the way through LADO", () => {
  it("shows a path only on a page inside another one", () => {
    for (const p of ["/load/5", "/load/new", "/load/5/cmr", "/paper/7", "/check", "/give/paste", "/give/12", "/deals/3", "/deals/new", "/money/4", "/money/new", "/money/out/new", "/settings/in/2", "/settings/out/kotkas", "/settings/reader", "/settings/folder", "/settings/programs/help"]) expect(isInner(p), p).toBe(true);
    for (const p of ["/today", "/loads", "/trucks", "/papers", "/bin", "/deals", "/money", "/money/out", "/money/own", "/money/bank", "/stock", "/send", "/give", "/settings", "/settings/start", "/settings/programs", "/more"]) expect(isInner(p), p).toBe(false);
  });
  it("knows what can be leafed through", () => {
    expect(leafOf("/load/28")).toEqual(["load", "28"]); expect(leafOf("/money/4")).toEqual(["money", "4"]);
    for (const p of ["/load/new", "/load/28/cmr", "/loads", "/money/out"]) expect(leafOf(p)).toBeNull();
  });
  it("counts in the list somebody came from", () => {
    expect(around("9,5,7", "5")).toEqual({ n: 2, of: 3, before: "9", after: "7" });
    expect(around("9,5,7", "9")).toMatchObject({ before: null, after: "5" }); expect(around("9,5,7", "7")).toMatchObject({ before: "5", after: null });
    for (const [list, id] of [["9,5,7", "4"], ["5", "5"], ["", "5"], [null, "5"]] as const) expect(around(list, id)).toBeNull();
  });
  it("writes a list down only when the page shows a part of it", () => {
    expect(idsOf([{ id: 3 }, { id: 1 }], 2)).toBeUndefined(); expect(idsOf([{ id: 3 }, { id: 1 }], 1)).toBe("3,1");
  });
  it("goes back to where somebody was", () => {
    expect(stepsBack(["/today", "/loads"], "/load/28")).toBe(1);
    expect(stepsBack(["/loads", "/check", "/check", "/check"], "/check")).toBe(4);
    expect(stepsBack(["/loads", "/load/28", "/load/28/cmr"], "/load/28")).toBe(3);
    expect(stepsBack(["/loads", "/load/new"], "/load/37")).toBe(2);
    expect(stepsBack(["/papers", "/paper/4", "/settings/reader"], "/paper/4")).toBe(3);
    expect(stepsBack(["/settings", "/paper/4"], "/settings/reader")).toBe(1);
  });
  it("does not leave LADO", () => {
    expect(stepsBack([], "/load/28")).toBe(0); expect(stepsBack(["/", "/sign-in"], "/load/28")).toBe(0); expect(stepsBack(["/loads", "/sign-in", "/load/new"], "/load/28")).toBe(0);
  });
});
