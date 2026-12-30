import { LANGS, type Lang } from "@/text";
import { SubNav } from "./chrome";

export const LoadTabs = ({ lang, on, papers }: { lang: Lang; on: "/loads" | "/trucks"; papers: boolean }) => <SubNav label={LANGS[lang].menu.loads} on={on} items={[["/loads", LANGS[lang].trucks.table], ["/trucks", LANGS[lang].trucks.title], ...(papers ? [["/papers", LANGS[lang].papers.link] as [string, string]] : [])]} />;
