import type { Metadata } from "next";
import { book, room } from "@/app/ask";
import { typeSale } from "@/app/money-actions";
import { session } from "@/app/session";
import { typedLine } from "@/core/invoice-form";
import { usualRate } from "@/core/vat";
import { InvoiceForm } from "@/ui/invoice-form";
import { accountPicks, partyNames, today } from "@/ui/picks";
import { Trail } from "@/ui/trail";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.sales.write });
export default async function Page() {
  const { t, lang, company } = await room("invoices", "money"), b = await book(), rate = usualRate(company.country, today()), due = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);
  const head = { party: "", code: "", vatNo: "", address: "", country: company.country, number: "", date: today(), due, iban: "", reference: "", net: "", vat: "", total: "" };
  return <div><Trail lang={lang} path={[[t.menu.money, "/money"], [t.money.tabs.out, "/money/out"]]} here={t.sales.write} /><h1>{t.sales.write}</h1><p className="lead mb-7">{t.sales.numbered}</p><InvoiceForm way="out" lang={lang} rate={rate} start={{ kind: "other", head, lines: [typedLine({ rate: String(rate) })] }} loads={[]} accounts={await accountPicks(lang)} parties={partyNames(b, "out")} save={typeSale} /></div>;
}
