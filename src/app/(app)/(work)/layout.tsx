import { session } from "@/app/session";
import { LoadTabs } from "@/ui/load-tabs";

/** The table, the trucks, the papers and the bin are one place. */
export default async function Layout({ children }: { children: React.ReactNode }) {
  const { lang, prefs, may } = await session();
  return <><LoadTabs lang={lang} trucks={prefs.parts.includes("trucks")} papers={may("approve")} bin={may("loads") || may("approve")} />{children}</>;
}
