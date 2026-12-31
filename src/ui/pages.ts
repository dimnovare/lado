import type { Part } from "@/core/people";
import type { IconName } from "./icon-paths";

export type Page = { href: string; key: "today" | "loads" | "deals" | "money" | "stock" | "send" | "give" | "more" | "set"; icon: IconName; at: string[] };
export const PAGE = {
  today: { href: "/today", key: "today", icon: "today", at: ["/today"] }, loads: { href: "/loads", key: "loads", icon: "loads", at: ["/loads", "/load/", "/trucks", "/check", "/papers", "/paper/", "/bin"] },
  deals: { href: "/deals", key: "deals", icon: "deal", at: ["/deal"] }, money: { href: "/money", key: "money", icon: "money", at: ["/money"] }, stock: { href: "/stock", key: "stock", icon: "scales", at: ["/stock"] },
  send: { href: "/send", key: "send", icon: "send", at: ["/send"] }, give: { href: "/give", key: "give", icon: "give", at: ["/give"] }, set: { href: "/settings", key: "set", icon: "set", at: ["/settings"] }, more: { href: "/more", key: "more", icon: "more", at: ["/more"] },
} satisfies Record<string, Page>;

/** Only what the company uses, in the order of the work. */
export function pagesOf(parts: Part[], money: boolean): Page[] {
  return [PAGE.today, PAGE.loads, ...(parts.includes("deals") ? [PAGE.deals] : []), ...(money && parts.includes("invoices") ? [PAGE.money] : []), ...(parts.includes("stock") ? [PAGE.stock] : []), PAGE.send];
}

/** The pages inside Settings, by the names of their tabs. */
export const SETTINGS = [["/settings", "flow"], ["/settings/start", "start"], ["/settings/parts", "parts"], ["/settings/companies", "companies"], ["/settings/rules", "rules"], ["/settings/programs", "programs"], ["/settings/people", "people"]] as const;
