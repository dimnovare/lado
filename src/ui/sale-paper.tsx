import { countryName, isLang } from "@/text";
import { showDate } from "@/core/clean";
import type { Own } from "@/core/einvoice";
import { sayIban } from "@/core/iban";
import type { Line } from "@/core/invoice";
import { sayAmount, sayMoney, sayPrice } from "@/core/money";
import { parts, taxWords } from "@/core/vat";
import type { Invoice } from "@/db/money";

/** The words of the printed invoice, in the languages our buyers read. */
const WORDS = {
  en: { name: "English", invoice: "Invoice", credit: "Credit note", to: "for invoice", seller: "Seller", buyer: "Buyer", code: "Registry code", vat: "VAT number", date: "Invoice date", due: "Pay by", what: "Description", qty: "Amount", price: "Price, €", sum: "Sum, €", net: "Without VAT", tax: "VAT", total: "To pay", bank: "Bank account", ref: "Reference number" },
  et: { name: "Eesti", invoice: "Arve", credit: "Kreeditarve", to: "arvele", seller: "Müüja", buyer: "Ostja", code: "Registrikood", vat: "KMKR number", date: "Arve kuupäev", due: "Maksetähtaeg", what: "Nimetus", qty: "Kogus", price: "Hind, €", sum: "Summa, €", net: "Summa käibemaksuta", tax: "Käibemaks", total: "Tasuda", bank: "Arvelduskonto", ref: "Viitenumber" },
  lv: { name: "Latviešu", invoice: "Rēķins", credit: "Kredītrēķins", to: "rēķinam", seller: "Pārdevējs", buyer: "Pircējs", code: "Reģistrācijas numurs", vat: "PVN numurs", date: "Rēķina datums", due: "Apmaksāt līdz", what: "Nosaukums", qty: "Daudzums", price: "Cena, €", sum: "Summa, €", net: "Summa bez PVN", tax: "PVN", total: "Apmaksai", bank: "Bankas konts", ref: "Atsauces numurs" },
  ru: { name: "Русский", invoice: "Счёт", credit: "Кредитный счёт", to: "к счёту", seller: "Продавец", buyer: "Покупатель", code: "Регистрационный код", vat: "Номер НДС", date: "Дата счёта", due: "Оплатить до", what: "Название", qty: "Количество", price: "Цена, €", sum: "Сумма, €", net: "Сумма без НДС", tax: "НДС", total: "К оплате", bank: "Счёт в банке", ref: "Номер ссылки" },
} as const;
export type PaperLang = keyof typeof WORDS;
export const PAPER_LANGS = (Object.keys(WORDS) as PaperLang[]).map((k) => ({ key: k, name: WORDS[k].name }));
export const isPaperLang = (v: unknown): v is PaperLang => typeof v === "string" && Object.hasOwn(WORDS, v);

export function SalePaper({ i, us, lang, first }: { i: Invoice; us: Own; lang: PaperLang; first: string | null }) {
  const w = WORDS[lang], num = lang === "en" ? "en" : "ru", bare = (c: number) => sayMoney(c, num, "").trim(), rates = parts(i), home = countryName(us.country, isLang(lang) ? lang : "en");
  const why = [...new Set(i.lines.map((l: Line) => taxWords(l.tax, us.country, i.kind === "goods")).filter(Boolean))];
  const Who = ({ title, name, code, vat, at }: { title: string; name: string | null; code: string | null; vat: string | null; at: string }) => <div><h3>{title}</h3><p><b>{name}</b></p>{at && <p>{at}</p>}{code && <p>{w.code} {code}</p>}{vat && <p>{w.vat} {vat}</p>}</div>;
  return (
    <article className="a4 bill" lang={lang}>
      <header><h2>{i.creditOf ? w.credit : w.invoice} {i.number}</h2>{i.creditOf && first && <p>{w.to} {first}</p>}<dl><dt>{w.date}</dt><dd>{showDate(i.date!)}</dd>{!i.creditOf && i.due && <><dt>{w.due}</dt><dd>{showDate(i.due)}</dd></>}</dl></header>
      <div className="bill-who">
        <Who title={w.seller} name={us.name} code={us.code} vat={us.vatNo} at={[us.address, [us.zip, us.town].filter(Boolean).join(" "), home].filter(Boolean).join(", ")} />
        <Who title={w.buyer} name={i.party} code={i.code} vat={i.vatNo} at={[i.address, i.country && countryName(i.country, isLang(lang) ? lang : "en")].filter(Boolean).join(", ")} />
      </div>
      <table><thead><tr><th scope="col">{w.what}</th><th scope="col">{w.qty}</th><th scope="col">{w.price}</th><th scope="col">{w.tax}</th><th scope="col">{w.sum}</th></tr></thead>
        <tbody>{i.lines.map((l, n) => <tr key={n}><td>{l.text}</td><td>{l.qty !== null && `${sayAmount(l.qty, num)} ${l.unit}`}</td><td>{l.price !== null && sayPrice(l.price, num)}</td><td>{l.rate} %</td><td>{bare(l.net)}</td></tr>)}</tbody>
      </table>
      <dl className="bill-sum"><dt>{w.net}</dt><dd>{bare(i.net ?? 0)}</dd>{rates.map((p) => <div key={`${p.rate}${p.tax}`} className="contents"><dt>{w.tax} {p.rate} %</dt><dd>{bare(p.vat)}</dd></div>)}<dt className="bill-total">{w.total}</dt><dd className="bill-total">{sayMoney(i.total ?? 0, num, i.currency)}</dd></dl>
      {why.map((x) => <p key={x} className="bill-why">{x}</p>)}
      {!i.creditOf && <footer>{us.iban && <p>{w.bank}: <b>{sayIban(us.iban)}</b>{us.bank && `, ${us.bank}`}</p>}{i.reference && <p>{w.ref}: <b>{i.reference}</b></p>}</footer>}
      <p className="bill-us">{[us.email, us.phone].filter(Boolean).join(", ")}</p>
    </article>
  );
}
