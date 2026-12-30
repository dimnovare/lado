import type { Side } from "@/core/forms";

// The printed papers are in English on every screen: that is the language carriers and authorities on both sides of a border read.

/** A value that belongs here but is not known yet is yellow on the screen and empty on paper. */
export const Val = ({ v, need }: { v?: string | null; need?: boolean }) => <dd className={need && !v ? "f-gap" : undefined}>{v}</dd>;
export const Tick = ({ on }: { on?: boolean }) => <span className="f-box" role="img" aria-label={on ? "yes" : "no"}>{on ? "x" : ""}</span>;

export function Cell({ size = 6, title, children }: { size?: 3 | 4 | 6 | 8 | 12; title: string; children?: React.ReactNode }) {
  return <div className={size === 6 ? undefined : `f-${size}`}><h2>{title}</h2>{children}</div>;
}
export function Party({ of, need }: { of: Side; need?: boolean }) {
  const { card } = of;
  return <dl><dt>Name:</dt><Val v={of.name} need={need} /><dt>Address:</dt><Val v={card.address} need={need} /><dt>Contact person:</dt><Val v={card.contact} need={need} /><dt>Tel.:</dt><Val v={card.phone} need={need} /><dt>Email:</dt><Val v={card.email} need={need} /></dl>;
}
/** Filled in by hand. */
export const Sign = ({ names = ["Name", "Date", "Signature"] }: { names?: string[] }) => <dl className="f-sign">{names.map((n) => <div key={n} className="contents"><dt>{n}:</dt><dd /></div>)}</dl>;
export const partyGaps = (s: Side) => [s.name, s.card.address, s.card.contact, s.card.phone, s.card.email].filter((v) => !v).length;
