import { LANGS, type Lang } from "@/text";
import { SubNav } from "./chrome";

export const LoadTabs = ({ lang, on }: { lang: Lang; on: "/loads" | "/trucks" | "/papers" }) => <SubNav label={LANGS[lang].menu.loads} on={on} items={[["/loads", LANGS[lang].trucks.table], ["/trucks", LANGS[lang].trucks.title], ["/papers", LANGS[lang].papers.link]]} />;
