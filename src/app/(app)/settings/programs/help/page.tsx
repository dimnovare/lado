import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { FIELD_KEYS } from "@/core/fields";
import { session } from "@/app/session";
import { Trail } from "@/ui/trail";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.dev.title });

export default async function Page() {
  const { t, lang } = await session(), d = t.dev, head = await headers();
  const host = head.get("host") ?? "localhost:3500", at = `${head.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https")}://${host}/api/v1`;
  const load = `{ "date": "2027-01-12", "ref": "5101", "sender": "Näidis OÜ", "fromPlace": "Tartu", "fromCountry": "EE", "receiver": "Paraugs SIA", "toPlace": "Rīga", "toCountry": "LV", "material": "Cardboard", "wasteCode": "150101", "kg": 23400, "carrier": "Näidis Veod OÜ", "truck": "412 BKT" }`;
  const parts: [string, string, string][] = [
    [d.give, d.giveText, `POST ${at}/loads\nAuthorization: Bearer lado_...\nContent-Type: application/json\n\n{ "loads": [\n  ${load}\n] }\n\n200  { "added": 1, "known": 0, "changed": 0, "ids": [31] }`],
    [d.file, d.fileText, `POST ${at}/files\nAuthorization: Bearer lado_...\nX-File-Name: january.xlsx\n\n(${"the file itself"})\n\n200  { "files": [ { "name": "january.xlsx", "what": "table", "state": "done", "added": 12, "known": 3, "changed": 0 } ] }`],
    [d.take, d.takeText, `GET ${at}/loads?register=APUS&step=ready\nAuthorization: Bearer lado_...\n\n200  { "loads": [ { "id": 31, "date": "2027-01-12", ...,\n  "companies": { "receiver": { "name": "Paraugs SIA", "code": "...", "address": "...", ... } },\n  "registers": { "APUS": { "step": "ready", "number": null, "missing": [] } } } ] }`],
    [d.record, d.recordText, `PUT ${at}/loads/31/records/APUS\nAuthorization: Bearer lado_...\nContent-Type: application/json\n\n{ "number": "LV-2027-000123" }`],
    [d.assist, d.assistText, `${at.replace("/api/v1", "/api/mcp")}\nAuthorization: Bearer lado_...`],
  ];
  return (
    <div>
      <Trail lang={lang} path={[[t.menu.set, "/settings"], [t.set.tabs.programs, "/settings/programs"]]} here={d.title} />
      <h1>{d.title}</h1>
      <p className="lead">{d.lead}</p>
      <p className="mt-3"><a href="/api/v1/openapi.json" className="link link-tall">{d.spec}</a></p>
      {parts.map(([name, says, code]) => <section key={name} className="mt-9"><h2>{name}</h2><p className="mt-1.5 mb-4 max-w-[72ch]">{says}</p><code className="code">{code}</code></section>)}
      <section className="mt-9">
        <h2>{d.fields}</h2>
        <dl className="note note-flow mt-4">{FIELD_KEYS.map((f) => <div key={f} className="cell cell-6 cell-wide pb-2.5!"><dt className="cell-name">{t.field[f]}{d.fieldNotes[f] && `: ${d.fieldNotes[f]}`}</dt><dd className="px-3.5 font-semibold">{f}</dd></div>)}</dl>
      </section>
      <section className="mt-9"><h2>{d.answers}</h2><ul className="rows mt-4">{d.codes.map(([code, says]) => <li key={code}><div className="row justify-start!"><b className="w-12">{code}</b><span className="min-w-0 flex-1 basis-[200px]">{says}</span></div></li>)}</ul></section>
    </div>
  );
}
