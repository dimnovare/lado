import type { Metadata, Viewport } from "next";
import { Sofia_Sans, Sofia_Sans_Extra_Condensed } from "next/font/google";
import { language } from "@/app/session";
import "./globals.css";

const text = Sofia_Sans({ subsets: ["latin", "latin-ext", "cyrillic"], variable: "--font-text", display: "swap" });
const narrow = Sofia_Sans_Extra_Condensed({ subsets: ["latin"], weight: "800", variable: "--font-narrow", display: "swap" });

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await language();
  return { title: { default: t.title, template: `${t.title}: %s` }, description: t.about, robots: { index: false, follow: false } };
}
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function Layout({ children }: { children: React.ReactNode }) {
  return <html lang={(await language()).lang} className={`${text.variable} ${narrow.variable}`}><body className="min-h-dvh">{children}</body></html>;
}
