import { expect, test } from "vitest";
import { stillFits } from "@/core/find";
import { type Kept, withThrown } from "@/core/thrown";

const row = (id: number | string) => ({ id }), was = ["a", "b", "c", "d"], gone = (id: string, all = was): Kept<{ id: string | number }> => ({ item: row(id), before: all.slice(0, all.indexOf(id)) });
const ids = (l: { id: string | number }[]) => l.map((x) => x.id).join("");

test("a thrown row stays where it stood, whatever goes first", () => {
  expect(ids(withThrown([row("a"), row("c"), row("d")], [gone("b")]))).toBe("abcd");
  expect(ids(withThrown([row("d")], [gone("c"), gone("a"), gone("b")]))).toBe("abcd");
  expect(ids(withThrown([row("c"), row("d")], [gone("b"), gone("a")]))).toBe("abcd");
  expect(ids(withThrown([], was.map((id) => gone(id)).reverse()))).toBe("abcd");
});
test("a row the server still has is not shown twice", () => expect(ids(withThrown(was.map(row), [gone("b")]))).toBe("abcd"));
test("taken back it is in its old place, wherever the server puts it, and only when the server has it", () => {
  const back = (id: string) => ({ ...gone(id), back: true });
  expect(ids(withThrown([row("c"), row("a"), row("b"), row("d")], [back("c")]))).toBe("abcd");
  expect(ids(withThrown([row("a"), row("b"), row("d")], [back("c")]))).toBe("abd");
});
test("something new above does not move it", () => expect(ids(withThrown([row("n"), row("a"), row("c"), row("d")], [gone("b")]))).toBe("nabcd"));

test("while the next answer is on its way only what still fits stays, and no count that may be wrong", () => {
  const groups = [
    { key: "loads" as const, n: 11, all: "/loads?find=riga", hits: [{ href: "/load/1", title: "Valmiera to Rīga", line: "5130, 30.12.2026" }, { href: "/load/2", title: "Riga to Warszawa", line: "5126, 27.12.2026" }] },
    { key: "firms" as const, n: 1, all: null, hits: [{ href: "/x", title: "Paraugs Transports SIA", line: "in 8 loads" }] },
  ];
  expect(stillFits(groups, "riga w").map((g) => [g.key, g.all, g.hits.map((h) => h.href)])).toEqual([["loads", null, ["/load/2"]]]);
  expect(stillFits(groups, "рига в").flatMap((g) => g.hits).length).toBeGreaterThan(0);
  expect(stillFits(groups, "riga")[0].hits.length).toBe(2);
});
