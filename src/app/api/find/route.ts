import { book } from "@/app/ask";
import { allPapers, companyLoads, session } from "@/app/session";
import { showDate, showKg } from "@/core/clean";
import { hayOf, nearest, ways, weigh } from "@/core/find";
import { sayMoney } from "@/core/money";
import { db } from "@/db";
import { listDeals } from "@/db/deals";
import { listParties } from "@/db/work";
import { routeOf } from "@/ui/bits";

export type Hit = { href: string; title: string; line: string };
export type Group = { key: "loads" | "papers" | "firms" | "money" | "deals"; hits: Hit[]; n: number; all: string | null };
export type Found = { groups: Group[]; near: string | null };
const MOST = 5;

/** Looks through everything this person may see in this company. What somebody has no right to is not even counted. */
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").slice(0, 100), { t, lang, company, prefs, may } = await session(), meant = ways(q);
  const loads = await companyLoads(), base = await db(), byId = new Map(loads.map((l) => [l.id, l]));
  const [papers, firms, invoices, deals] = await Promise.all([allPapers(), listParties(base, company.id, loads), may("approve") && prefs.parts.includes("invoices") ? book().then((b) => b.invoices) : [], may("loads") && prefs.parts.includes("deals") ? listDeals(base, company.id) : []]);
  const list = (...parts: unknown[]) => parts.filter(Boolean).join(", "), to = encodeURIComponent(q);
  // In front stands what fits best; of the same, what is newest.
  const pick = <T,>(key: Group["key"], from: T[], hay: (x: T) => string, hit: (x: T) => Hit, all: string | null): Group => {
    const got = from.map((x) => ({ x, w: weigh(hay(x), meant) })).filter((r) => r.w > 0).sort((a, b) => b.w - a.w);
    return { key, n: got.length, hits: got.slice(0, MOST).map((r) => hit(r.x)), all: got.length > MOST ? all : null };
  };
  const groups = !meant.length ? [] : [
    pick("loads", loads, (l) => hayOf(l.ref, l.sender, l.fromPlace, l.receiver, l.toPlace, l.material, l.carrier, l.truck, l.trailer, l.wasteCode, l.ticket, l.date && showDate(l.date), l.kg, ...Object.values(l.records)), (l) => ({ href: `/load/${l.id}`, title: routeOf(l, lang), line: list(l.ref, l.date && showDate(l.date), l.material, l.kg && `${showKg(l.kg)} ${t.kg}`, l.truck) }), `/loads?find=${to}`),
    pick("money", invoices, (i) => hayOf(i.party, i.number, i.date && showDate(i.date)), (i) => ({ href: `/money/${i.id}`, title: list(i.party ?? t.money.noParty, i.number), line: list(i.date && showDate(i.date), i.total !== null && sayMoney(i.total, lang, i.currency)) }), `/money?show=all&find=${to}`),
    pick("deals", deals, (d) => hayOf(d.ref, d.material, d.seller, d.buyer, d.fromPlace, d.toPlace, d.wasteCode), (d) => ({ href: `/deals/${d.id}`, title: list(d.ref, d.material), line: t.ask.fromTo(d.seller ?? d.fromPlace ?? "?", d.buyer ?? d.toPlace ?? "?") }), `/deals?show=all&find=${to}`),
    pick("papers", papers, (p) => { const l = p.loadId ? byId.get(p.loadId) : null; return hayOf(p.name, t.paper.kinds[p.kind], l?.ref, l?.truck, l?.fromPlace, l?.toPlace, l?.sender, l?.receiver); }, (p) => { const l = p.loadId ? byId.get(p.loadId) : null; return { href: `/paper/${p.id}`, title: `${t.paper.kinds[p.kind]}, ${p.name}`, line: l ? list(routeOf(l, lang), l.ref) : t.papers.noLoad }; }, `/papers?find=${to}`),
    pick("firms", firms, (f) => hayOf(f.name, f.card.code, f.card.address, f.card.contact, f.card.email), (f) => ({ href: `/settings/companies?find=${encodeURIComponent(f.name)}`, title: f.name, line: list(f.card.code, f.loads > 0 && t.firms.inLoads(f.loads)) }), `/settings/companies?find=${to}`),
  ].filter((g) => g.n);
  const near = groups.length || !meant.length ? null : nearest(q, [...loads.flatMap((l) => [l.sender, l.receiver, l.fromPlace, l.toPlace, l.material, l.carrier, l.ref].filter((x): x is string => !!x)), ...firms.map((f) => f.name), ...invoices.map((i) => i.party ?? ""), ...deals.map((d) => d.material ?? "")]);
  return Response.json({ groups, near } satisfies Found, { headers: { "cache-control": "no-store" } });
}
