import type { Metadata } from "next";
import { book, room } from "@/app/ask";
import { session } from "@/app/session";
import { fileMoney } from "@/core/money";
import { sayIban } from "@/core/iban";
import { db } from "@/db";
import { freeNumber, ownOf } from "@/db/money";
import { MoneyRules, OwnForm } from "@/ui/own-form";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.own.title });
export default async function Page() {
  const { t, lang, company } = await room("invoices", "money"), b = await book(), nextNo = await freeNumber(await db(), company.id, new Date().toISOString().slice(0, 4), b.prefs.lastNo), o = ownOf(b.company), s = (v: string | null) => v ?? "";
  return (
    <div className="mx-auto max-w-[820px]"><h1>{t.own.title}</h1><p className="lead mb-6">{t.own.lead}</p>
      <OwnForm lang={lang} own={{ code: s(o.code), vatNo: s(o.vatNo), address: s(o.address), town: s(o.town), zip: s(o.zip), iban: o.iban ? sayIban(o.iban) : "", bank: s(o.bank), email: s(o.email), phone: s(o.phone) }} />
      <h2 className="mt-12 mb-5">{t.own.rules}</h2><MoneyRules lang={lang} payBy={b.prefs.payBy} auto={fileMoney(b.prefs.auto).replace(/\.00$/, "")} lastNo={b.prefs.lastNo ?? ""} nextNo={nextNo} /></div>
  );
}
