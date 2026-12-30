import type { Metadata } from "next";
import { session } from "@/app/session";
import { Tabs } from "@/ui/chrome";
import { PartsPanel } from "@/ui/parts-panel";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.parts.title });

export default async function Page() {
  const { t, lang, prefs, may } = await session();
  return <><Tabs lang={lang} /><div className="max-w-[900px]"><h1>{t.parts.title}</h1><p className="lead">{t.parts.lead}</p><PartsPanel lang={lang} parts={prefs.parts} can={may("company")} /></div></>;
}
