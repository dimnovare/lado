import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { OPEN_FOR_REAL } from "@/core/plans";
import { REGISTERS } from "@/core/registers";
import { language, visitor } from "@/app/session";
import { hasGoogle, hasLetters, isLocal } from "@/db/sign-in";
import { Icon } from "@/ui/icons";
import { SignIn } from "@/ui/sign-in";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await language()).t.door.title });

export default async function Page({ searchParams }: PageProps<"/sign-in">) {
  const [{ t, lang }, who, q] = await Promise.all([language(), visitor(), searchParams]);
  if (who) redirect("/today");
  const d = t.door, says: [string, string, string][] = [["", t.load.title, "1042"], ["", t.field.kg, "24 350"], ["cell-12", t.field.material, t.site.demo.codes["150101"]], ["", t.field.fromPlace, "Tallinn"], ["", t.field.toPlace, "Rīga"]];
  return (
    <div className="door">
      <section className="door-form">
        <div className="door-in">
          <SignIn lang={lang} google={hasGoogle()} letters={hasLetters()} failed={typeof q.error === "string"} />
          {!isLocal() && !OPEN_FOR_REAL && <p className="soft small mt-8 border-t border-line pt-4">{t.account.trial}</p>}
        </div>
      </section>
      <aside className="door-side">
        <div>
          <p className="door-says">{d.side.title}</p>
          <div className="door-note" aria-hidden="true">
            <dl className="note">{says.map(([wide, name, v]) => <div key={name} className={`cell cell-6 ${wide}`}><dt className="cell-name">{name}</dt><dd className="cell-value">{v}</dd></div>)}</dl>
            {REGISTERS.filter((r) => r === "KOTKAS" || r === "APUS").map((r, i) => <p key={r} style={{ marginInline: (i + 1) * 12 }}><b>{r}</b><span className="tag tag-ok"><Icon name="tick" size={17} />{t.load.ready}</span></p>)}
          </div>
          <ul>{d.side.points.map((p) => <li key={p}><Icon name="tick" size={22} />{p}</li>)}</ul>
        </div>
      </aside>
    </div>
  );
}
