import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { Icon } from "@/ui/icons";
import { session } from "@/app/session";
import { isLocal } from "@/db/sign-in";
import { Trail } from "@/ui/trail";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.folder.title });

export default async function Page() {
  const { t, lang } = await session(), x = t.folder, head = await headers(), host = head.get("host") ?? "localhost:3500";
  const at = `${head.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")}://${host}`;
  const act = [null, <Link key="k" href="/settings/programs?may=give" className="btn btn-quiet btn-small">{x.makeKey}</Link>, <a key="d" href="/lado-folder.ps1" download className="btn btn-quiet btn-small">{x.download}</a>];
  return (
    <div>
      <Trail lang={lang} path={[[t.menu.set, "/settings"], [t.set.tabs.flow, "/settings"]]} here={x.title} />
      <h1>{x.title}</h1>
      <p className="lead">{x.lead}</p>
      <ol className="rows mt-8">
        {x.steps.map(([name, says], i) => (
          <li key={name}><div className="row"><span className="grid size-9 flex-none place-items-center rounded-full bg-tint font-bold text-act">{i + 1}</span><span className="min-w-0 flex-1 basis-[260px]"><b>{name}</b><span className="soft block">{says}</span></span>{act[i]}</div></li>
        ))}
      </ol>
      <h2 className="mt-9">{x.run}</h2>
      <code className="code mt-3">{`powershell -ExecutionPolicy Bypass -File lado-folder.ps1 -Folder "C:\\Scales\\Reports" -Lado "${at}" -Watch`}</code>
      <p className="soft mt-2">{x.runHint}</p>
      <ul className="mt-7 grid gap-2.5">{x.facts.map((f) => <li key={f} className="flex gap-3"><Icon name="tick" size={22} className="mt-1 text-act" /><span className="max-w-[68ch]">{f}</span></li>)}</ul>
      {isLocal() && <p className="soft mt-6 max-w-[68ch]">{x.local}</p>}
    </div>
  );
}
