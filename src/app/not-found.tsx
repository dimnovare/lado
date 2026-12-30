import Link from "next/link";
import { language } from "@/app/session";

export default async function NotFound() {
  const { t } = await language();
  return <section className="mx-auto max-w-[640px] px-4 py-16"><h1>{t.notFound}</h1><Link href="/today" className="btn mt-8">{t.menu.today}</Link></section>;
}
