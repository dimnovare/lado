import type { Metadata } from "next";
import Link from "next/link";
import { session } from "@/app/session";
import { pagesOf } from "@/ui/pages";
import { Icon } from "@/ui/icons";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.menu.more });

/** Everything that does not fit under the thumb on a phone. */
export default async function Page() {
  const { t, prefs, may } = await session(), all = pagesOf(prefs.parts, may("approve"));
  return (
    <div className="max-w-[640px]"><h1>{t.menu.more}</h1>
      <ul className="rows mt-6">{[...all.map((p) => [p.href, p.icon, t.menu[p.key]] as const), ...(may("approve") ? [["/papers", "paper", t.papers.link] as const] : []), ["/settings", "set", t.menu.set] as const, ["/settings/people", "people", t.account.people] as const].map(([href, icon, name]) => <li key={href}><Link href={href} className="row"><Icon name={icon} size={26} className="text-act" /><b className="text-[20px]">{name}</b></Link></li>)}</ul>
    </div>
  );
}
