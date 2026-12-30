import Link from "next/link";
import { language, visitor } from "@/app/session";
import { LangPick } from "@/ui/chrome";
import { Mark } from "@/ui/icons";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const [{ lang, t }, who] = await Promise.all([language(), visitor()]), s = t.site;
  return (
    <>
      <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:z-30 focus:bg-sheet focus:p-3">{t.skipTo}</a>
      <header className="top">
        <div className="top-in site-top">
          <Link href="/" className="brand"><Mark />LADO</Link>
          <nav aria-label="LADO"><ul className="site-nav"><li><Link href="/pricing">{s.pricing}</Link></li></ul></nav>
          <div className="picks items-center"><LangPick lang={lang} short /><Link href={who ? "/today" : "/sign-in"} className="btn btn-small">{who ? s.open : t.door.title}</Link></div>
        </div>
      </header>
      <main id="content">{children}</main>
      <footer className="site-foot"><div className="site-in"><p><b>LADO</b> {s.foot}</p><p><Link href="/pricing" className="link link-tall">{s.pricing}</Link></p><p className="soft">{s.maker}</p></div></footer>
    </>
  );
}
