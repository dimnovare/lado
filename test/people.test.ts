import { sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { can, cleanEmail, ownDomain, ROLES } from "@/core/people";
import { open, type Db } from "@/db/open";
import { adopt, companiesOf, foundCompany, invite, letIn, listPeople, setDomain, setRole, uninvite, within } from "@/db/people";
import { user } from "@/db/schema";

let db: Db;
beforeAll(async () => { db = await open("memory"); }, 30_000);
beforeEach(async () => { await db.execute(sql`truncate "user", members, invites, outs, rate_limit cascade`); await db.execute(sql`update companies set domain = null, domain_role = null`); });

const person = async (id: string, email: string, emailVerified = true) => { await db.insert(user).values({ id, email, name: "", emailVerified }); return { id, email, emailVerified }; };

describe("addresses", () => {
  it("are cleaned, and nonsense is refused", () => {
    expect(cleanEmail("  Mari@Example.EE ")).toBe("mari@example.ee");
    for (const bad of ["", "mari", "mari@", "mari@example", "a b@example.ee", "mari@example.ee, jaan@example.ee", "<mari@example.ee>"]) expect(cleanEmail(bad)).toBeNull();
  });
  it("of a mail service for everybody say nothing about the company", () => {
    expect(ownDomain("a@gmail.com")).toBeNull();
    expect(ownDomain("a@inbox.lv")).toBeNull();
    for (const d of ["yahoo.de", "hotmail.co.uk", "outlook.fr", "live.nl", "gmx.net", "gmx.at", "t-online.de", "takas.lt", "mail.ee", "yandex.com.tr", "seznam.cz", "pp.inet.fi", "proton.me"]) expect(ownDomain(`a@${d}`), d).toBeNull();
    for (const d of ["example.ee", "liveworks.ee", "gmail-waste.lv", "gmx-metall.de"]) expect(ownDomain(`a@${d}`)).toBe(d);
  });
});

describe("rights", () => {
  it("follow the kind of person", () => {
    expect(ROLES.map((r) => (["loads", "approve", "money", "company"] as const).filter((m) => can(r, m)))).toEqual([["loads", "approve", "money", "company"], ["loads", "approve"], ["loads", "approve", "money"], []]);
  });
});

describe("tries", () => {
  it("are counted for each address and start again later", async () => {
    const at = 1_800_000_000_000, tries: boolean[] = []; for (let i = 0; i < 4; i++) tries.push(await within(db, "code a", 3, 60_000, at + i));
    expect(tries).toEqual([true, true, true, false]); expect(await within(db, "code b", 3, 60_000, at)).toBe(true); expect(await within(db, "code a", 3, 60_000, at + 60_001)).toBe(true);
  });
  it("made at the same moment are all counted", async () => { expect((await Promise.all(Array.from({ length: 8 }, () => within(db, "code c", 5, 60_000)))).filter(Boolean)).toHaveLength(5); });
});

describe("coming in", () => {
  it("somebody who was removed does not come back through the domain, only when asked again", async () => {
    const boss = await person("b", "boss@example.ee"), a = await person("a", "A@Example.ee"); await invite(db, 1, boss.email, "owner"); await letIn(db, boss); await setDomain(db, 1, boss, "office");
    expect(await letIn(db, a)).toBe(1); await setRole(db, 1, "a", null); expect(await letIn(db, a)).toBe(0); expect(await companiesOf(db, "a")).toEqual([]);
    await invite(db, 1, "a@example.ee", "look"); await letIn(db, a); expect((await companiesOf(db, "a")).map((c) => c.role)).toEqual(["look"]);
  });
  it("nobody sees a company that did not let them in", async () => {
    const a = await person("a", "a@example.ee");
    expect(await letIn(db, a)).toBe(0);
    expect(await companiesOf(db, "a")).toEqual([]);
  });
  it("an asked address opens exactly that company, once it is proved", async () => {
    expect(await invite(db, 2, " Books@Example.ee ", "books")).toBe("waits");
    const loose = await person("a", "books@example.ee", false);
    expect(await letIn(db, loose)).toBe(0);
    expect(await letIn(db, { ...loose, emailVerified: true })).toBe(1);
    expect(await companiesOf(db, "a")).toEqual([{ id: 2, name: "Paraugs SIA", country: "LV", readsADay: 20, role: "books" }]);
    expect((await listPeople(db, 2)).asked).toEqual([]);
  });
  it("an invitation that was taken back opens nothing", async () => {
    await invite(db, 1, "a@example.ee", "office"); await uninvite(db, 2, "a@example.ee"); expect((await listPeople(db, 1)).asked).toHaveLength(1);
    await uninvite(db, 1, "a@example.ee");
    expect(await letIn(db, await person("a", "a@example.ee"))).toBe(0);
  });
  it("somebody LADO knows is in at once, and keeps the role they have", async () => {
    await person("a", "a@example.ee");
    expect(await invite(db, 1, "a@example.ee", "look")).toBe("in");
    expect(await invite(db, 1, "a@example.ee", "owner")).toBe("there");
    expect((await companiesOf(db, "a"))[0].role).toBe("look");
  });
  it("by the domain of the company only when that is switched on, and never as the one who runs it", async () => {
    const boss = await person("b", "boss@example.ee"), private_ = await person("p", "p@gmail.com");
    expect(await setDomain(db, 1, private_, "office")).toBe(false);
    expect(await setDomain(db, 1, boss, "owner")).toBe(false);
    const a = await person("a", "a@example.ee"), other = await person("o", "a@example.ee.evil.com");
    expect(await letIn(db, a)).toBe(0);
    expect(await setDomain(db, 1, boss, "look")).toBe(true);
    expect(await letIn(db, other)).toBe(0);
    expect(await letIn(db, a)).toBe(1);
    expect((await companiesOf(db, "a"))[0].role).toBe("look");
    await setDomain(db, 1, private_, null);
    expect((await listPeople(db, 1)).domain).toBeNull();
  });
});

describe("running a company", () => {
  it("somebody always has to run it", async () => {
    await person("a", "a@example.ee"); await person("b", "b@example.ee");
    const id = await foundCompany(db, "a", "Uus OÜ", "EE");
    await invite(db, id, "b@example.ee", "office");
    expect(await setRole(db, id, "a", "look")).toBe(false);
    expect(await setRole(db, id, "a", null)).toBe(false);
    expect(await setRole(db, id, "b", "owner")).toBe(true);
    expect(await setRole(db, id, "a", null)).toBe(true);
    expect(await companiesOf(db, "a")).toEqual([]);
    expect(await setRole(db, 1, "b", "owner")).toBe(false);
  });
  it("companies from before the sign-in go to the first person only", async () => {
    await person("a", "a@example.ee"); await person("b", "b@example.ee");
    await adopt(db, "a"); await adopt(db, "b");
    expect((await companiesOf(db, "a")).map((c) => c.id)).toEqual(expect.arrayContaining([1, 2]));
    expect(await companiesOf(db, "b")).toEqual([]);
  });
});
