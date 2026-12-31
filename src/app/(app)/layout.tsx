import type { Metadata } from "next";
import Link from "next/link";
import { OPEN_FOR_REAL } from "@/core/plans";
import { countOpen } from "@/db/work";
import { companyLoads, openPapers, session } from "@/app/session";
import { isLocal } from "@/db/sign-in";
import { Account, Menu } from "@/ui/chrome";
import { Finder, type Go } from "@/ui/finder";
import { Icon, Mark } from "@/ui/icons";
import { Moving, Room } from "@/ui/moving";
import { pagesOf, SETTINGS } from "@/ui/pages";
import { GoneBar } from "@/ui/trash";

export const generateMetadata = async (): Promise<Metadata> => { const { t } = await session(); return { title: { default: `${t.title}: ${t.menu.today}`, template: `${t.title}: %s` } }; };

export default async function Layout({ children }: { children: React.ReactNode }) {
  const [{ lang, companies, company, prefs, user, t, may }, loads, papers] = await Promise.all([session(), companyLoads(), openPapers()]), open = countOpen(loads) + papers.length;
  // What the search window can open by its name. The first three stand there before anything is typed.
  const go: Go[] = [
    ...(may("loads") ? [{ href: "/give", name: t.menu.give, icon: "give", first: true } as const, { href: "/load/new", name: t.load.new, icon: "plus", first: !open } as const, { href: "/check", name: open ? t.loads.questions(open) : t.nav.ask, icon: "ask", first: open > 0 } as const] : []), { href: "/send", name: t.menu.send, icon: "send", first: true },
    ...pagesOf(prefs.parts, may("approve")).filter((p) => p.key !== "send").map((p): Go => ({ href: p.href, name: t.menu[p.key], icon: p.icon })), ...(prefs.parts.includes("trucks") ? [{ href: "/trucks", name: t.trucks.title, icon: "truck" } as const] : []), ...(may("approve") ? [{ href: "/papers", name: t.papers.title, icon: "paper" } as const] : []), { href: "/bin", name: t.bin.title, icon: "bin" },
    ...SETTINGS.map(([href, key]): Go => ({ href, name: t.set.tabs[key], icon: "set" })), { href: "/settings/reader", name: t.reader.title, icon: "photo" }, { href: "/settings/folder", name: t.folder.title, icon: "folder" },
  ];
  return (
    <Room lang={lang}><Moving /><div className="max-[1179px]:pb-[calc(70px+env(safe-area-inset-bottom))] print:pb-0!">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:z-30 focus:bg-sheet focus:p-3">{t.skipTo}</a>
      <header className="top">
        <div className="top-in">
          <Link href="/today" className="brand"><Mark />LADO</Link>
          <Menu lang={lang} open={open} parts={prefs.parts} money={may("approve")} />
          <div className="picks">
            <Finder lang={lang} go={go} />
            {may("loads") && <Link href="/give" className="btn btn-small give-go"><Icon name="give" size={20} />{t.menu.give}</Link>}
            <Account lang={lang} company={company} companies={companies} email={user.email} />
          </div>
        </div>
      </header>
      <main id="content" data-room={company.id} className="wrap">{children}</main>
      <GoneBar lang={lang} />
      {(isLocal() || !OPEN_FOR_REAL) && <footer className="px-4 pb-6 text-center text-[16px] text-soft">{isLocal() ? t.account.practice : t.account.trial}</footer>}
    </div></Room>
  );
}
