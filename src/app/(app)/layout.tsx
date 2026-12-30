import type { Metadata } from "next";
import Link from "next/link";
import { OPEN_FOR_REAL } from "@/core/plans";
import { countOpen } from "@/db/work";
import { companyLoads, openPapers, session } from "@/app/session";
import { isLocal } from "@/db/sign-in";
import { Account, Menu } from "@/ui/chrome";
import { Icon, Mark } from "@/ui/icons";

export const generateMetadata = async (): Promise<Metadata> => { const { t } = await session(); return { title: { default: `${t.title}: ${t.menu.today}`, template: `${t.title}: %s` } }; };

export default async function Layout({ children }: { children: React.ReactNode }) {
  const [{ lang, companies, company, prefs, user, t, may }, loads, papers] = await Promise.all([session(), companyLoads(), openPapers()]);
  return (
    <div className="max-[1179px]:pb-[calc(70px+env(safe-area-inset-bottom))] print:pb-0!">
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:z-30 focus:bg-sheet focus:p-3">{t.skipTo}</a>
      <header className="top">
        <div className="top-in">
          <Link href="/today" className="brand"><Mark />LADO</Link>
          <Menu lang={lang} open={countOpen(loads) + papers.length} parts={prefs.parts} money={may("approve")} />
          <div className="picks">
            {may("loads") && <Link href="/give" className="btn btn-small give-go"><Icon name="give" size={20} />{t.menu.give}</Link>}
            <Account lang={lang} company={company} companies={companies} email={user.email} />
          </div>
        </div>
      </header>
      <main id="content" data-room={company.id} className="wrap">{children}</main>
      {(isLocal() || !OPEN_FOR_REAL) && <footer className="px-4 pb-6 text-center text-[16px] text-soft">{isLocal() ? t.account.practice : t.account.trial}</footer>}
    </div>
  );
}
