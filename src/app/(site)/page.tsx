import type { Metadata } from "next";
import Link from "next/link";
import { language, visitor } from "@/app/session";
import { countryName } from "@/text";
import { CopyDemo } from "@/ui/copy-demo";
import { today } from "@/ui/picks";

export const generateMetadata = async (): Promise<Metadata> => { const { t } = await language(); return { title: { absolute: t.site.title }, description: t.site.about }; };

export default async function Page() {
  const [{ lang, t }, who] = await Promise.all([language(), visitor()]), s = t.site, names = Object.fromEntries(["EE", "LV", "LT", "FI", "PL", "DE"].map((c) => [c, countryName(c, lang)]));
  const Start = () => <div className="flex flex-wrap items-center gap-4"><Link href={who ? "/today" : "/sign-in"} className="btn">{who ? s.open : s.start}</Link>{!who && <Link href="/pricing" className="link link-tall">{s.pricing}</Link>}</div>;
  return (
    <>
      <section className="site-in hero">
        <div><h1>{s.hero}</h1><p className="lead">{s.lead}</p><div className="mt-8"><Start /></div>{!who && <p className="soft mt-3">{s.startNote}</p>}</div>
        <CopyDemo lang={lang} names={names} day={today() < "2027-01-01" ? "2027-01-12" : today()} />
      </section>
      <section className="site-band"><div className="site-in"><h2>{s.way.title}</h2><ol className="way">{s.way.steps.map(([title, text]) => <li key={title}><h3>{title}</h3><p>{text}</p></li>)}</ol></div></section>
      <section className="site-in"><h2>{s.more.title}</h2><p className="lead">{s.more.lead}</p><dl className="work">{s.more.rows.map(([title, text]) => <div key={title}><dt>{title}</dt><dd>{text}</dd></div>)}</dl></section>
      <section className="site-band"><div className="site-in"><h2>{s.calm.title}</h2><dl className="never">{s.calm.rows.map(([title, text]) => <div key={title}><dt>{title}</dt><dd>{text}</dd></div>)}</dl></div></section>
      <section className="site-in site-end"><h2>{s.end}</h2><Start /></section>
    </>
  );
}
