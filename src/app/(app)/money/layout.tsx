import { room } from "@/app/ask";
import { MoneyTabs } from "@/ui/money-tabs";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const { lang, prefs, may } = await room("invoices", "approve");
  return <><MoneyTabs lang={lang} all={may("money")} books={prefs.parts.includes("books")} />{children}</>;
}
