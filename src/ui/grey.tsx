"use client";

import { usePathname } from "next/navigation";
import { LANGS } from "@/text";
import { useLang } from "./moving";
import { isInner } from "@/core/way";

// While a page is being fetched its place is held by grey shapes of the same size, so nothing jumps when it comes.
const B = ({ w, h = 18, className = "" }: { w: number | string; h?: number; className?: string }) => <span className={`grey ${className}`} style={{ width: w, height: h }} />;
const times = (n: number) => Array.from({ length: n }, (_, i) => i);
const Head = () => <><B w="min(300px, 70%)" h={38} /><B w="min(460px, 92%)" h={20} className="mt-4" /></>;
const Rows = ({ n = 6 }) => <div className="rows">{times(n).map((i) => <div key={i} className="row min-h-[76px]!"><span className="grid flex-1 gap-2.5"><B w={i % 2 ? "44%" : "58%"} /><B w={i % 2 ? "30%" : "24%"} h={14} /></span><B w={104} h={26} /></div>)}</div>;
const Pills = ({ n = 4 }) => <div className="mt-8 mb-4 flex flex-wrap gap-2">{times(n).map((i) => <B key={i} w={118} h={44} />)}</div>;
const Cells = ({ n = 12 }) => <div className="note">{times(n).map((i) => <div key={i} className="cell min-h-[66px] gap-2 px-3.5!"><B w="38%" h={12} /><B w={i % 3 ? "54%" : "72%"} /></div>)}</div>;

const SHAPES = {
  list: () => <><Head /><Pills /><Rows /></>,
  table: () => <><B w="100%" h={92} /><Pills /><Rows n={9} /></>,
  today: () => <><Head /><div className="mt-8 grid items-start gap-8 lg:grid-cols-[1.9fr_1fr]"><Rows /><Rows n={3} /></div></>,
  form: () => <><Head /><div className="mt-8"><Cells /></div></>,
  paper: () => <div className="paper-beside"><B w="100%" h={520} /><div><B w="60%" h={38} /><div className="mt-6"><Cells n={9} /></div></div></div>,
  lanes: () => <><Head /><div className="lanes">{times(4).map((i) => <div key={i} className="grid gap-3"><B w="70%" h={24} /><B w="100%" h={132} /><B w="100%" h={132} /></div>)}</div></>,
  flow: () => <><Head /><div className="flow mt-9">{[5, 1, 7].map((n, i) => <div key={i} className={`grid gap-2.5 ${i === 1 ? "max-lg:hidden" : ""}`}>{times(n).map((k) => <B key={k} w="100%" h={i === 1 ? 150 : 66} />)}</div>)}</div></>,
};
const shapeOf = (at: string): keyof typeof SHAPES =>
  at === "/today" ? "today" : at === "/loads" ? "table" : at === "/trucks" ? "lanes" : at === "/settings" ? "flow" : /^\/paper\/|^\/money\/\d|^\/check/.test(at) ? "paper" : /^\/load\/|\/new$|^\/deals\/\d|^\/settings\/(in|out|start)|\/own$/.test(at) ? "form" : "list";

export default function Grey() {
  const at = usePathname(), Shape = SHAPES[shapeOf(at)];
  return <div className="greys"><p role="status" className="sr-only">{LANGS[useLang()].wait.page}</p><div aria-hidden="true">{isInner(at) && <div className="trail"><B w="min(260px, 60%)" /></div>}<Shape /></div></div>;
}
