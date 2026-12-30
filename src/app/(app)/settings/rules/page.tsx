import type { Metadata } from "next";
import { partyKey } from "@/core/cards";
import { FIELD_KEYS } from "@/core/fields";
import { showPct } from "@/core/slack";
import { db } from "@/db";
import { listOwnSlacks } from "@/db/slack";
import { known, listRules } from "@/db/work";
import { countryList } from "@/text";
import { Tabs } from "@/ui/chrome";
import { RulesPanel } from "@/ui/rules-panel";
import { show } from "@/ui/show";
import { WeightRules } from "@/ui/weights";
import { companyLoads, session } from "@/app/session";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.rules.title });

export default async function Page() {
  const [{ t, lang, company, prefs, may }, loads] = await Promise.all([session(), companyLoads()]), rules = await listRules(await db(), company.id);
  const base = await db(), money = may("money") && (prefs.parts.includes("trucks") || prefs.parts.includes("invoices")), typed = (s: { kg: number; pct: number }) => ({ kg: String(s.kg), pct: showPct(s.pct, lang) });
  return (
    <>
      <Tabs lang={lang} />
      <div className="max-w-[900px]">
        <h1>{t.rules.title}</h1>
        <p className="lead">{t.rules.lead}</p>
        <RulesPanel key={company.id} lang={lang} countries={countryList(lang)} known={Object.fromEntries(FIELD_KEYS.map((f) => [f, known(loads, f).map((v) => show(f, v, lang))]))}
          rules={rules.map((r) => ({ id: r.id, field: r.field, value: show(r.field, r.value, lang), thenField: r.thenField, thenValue: show(r.thenField, r.thenValue, lang), used: r.used }))} />
        {money && <section id="weights" className="mt-14 scroll-mt-6"><h2>{t.weights.title}</h2><p className="mt-2 max-w-[62ch]">{t.weights.lead}</p>
          <WeightRules key={`w${company.id}`} lang={lang} usual={typed({ kg: prefs.slack, pct: prefs.slackPct })} own={(await listOwnSlacks(base, company.id)).map((o) => ({ name: o.name, ...typed(o) }))} names={[...new Set(loads.flatMap((l) => [l.receiver, l.sender]).filter((n): n is string => !!n && partyKey(n) !== partyKey(company.name)))].sort((a, b) => a.localeCompare(b))} /></section>}
      </div>
    </>
  );
}
