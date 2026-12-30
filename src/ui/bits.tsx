import { stepFor, stepOf } from "@/core/check";
import type { Register } from "@/core/registers";
import type { FieldKey, LoadValues } from "@/core/fields";
import type { Load } from "@/db/work";
import { countryName, LANGS, type Lang } from "@/text";
import { Icon } from "./icons";
import { show } from "./show";

export const routeOf = (l: LoadValues, lang: Lang) => {
  const side = (place: string | null, country: string | null) => place ?? (country ? countryName(country, lang) : LANGS[lang].ask.someone);
  return LANGS[lang].ask.fromTo(side(l.fromPlace, l.fromCountry), side(l.toPlace, l.toCountry));
};

/** One tag for each register that needs the load. The word and the sign say the same as the colour. */
export function Registers({ load, lang }: { load: Load; lang: Lang }) {
  const t = LANGS[lang], rs = load.registers;
  if (!rs.length) return stepOf(load) === "waits" ? <span className="tag tag-wait">{t.loads.unknown}</span> : <span className="text-[16px] text-soft">{t.loads.noRegister}</span>;
  return <span className="flex flex-wrap gap-1.5">{rs.map((r) => <RegisterTag key={r} register={r} load={load} lang={lang} />)}</span>;
}

export function RegisterTag({ register, load, lang }: { register: Register; load: Load; lang: Lang }) {
  const t = LANGS[lang], step = stepFor(register, load);
  const says = { sent: t.loads.done, ready: t.loads.ready, waits: t.loads.open }[step];
  return (
    <span className={`tag ${{ sent: "tag-ok", ready: "tag-go", waits: "tag-wait" }[step]}`} title={says}>
      {step !== "ready" && <Icon name={step === "sent" ? "tick" : "wait"} size={17} />}{register}<span className="sr-only">: {says}</span>
    </span>
  );
}

/** The load in short, next to a question about it. */
export function LoadStrip({ load, lang, asked }: { load: Load; lang: Lang; asked?: FieldKey }) {
  const t = LANGS[lang];
  const rows: FieldKey[] = ["date", "ref", "sender", "fromPlace", "receiver", "toPlace", "material", "wasteCode", "kg", "carrier", "truck"];
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5 text-[17px]">
      {rows.filter((f) => load[f] !== null || f === asked).map((f) => (
        <div key={f} className="contents">
          <dt className="text-soft">{t.field[f]}</dt>
          <dd className={load[f] === null ? "justify-self-start rounded bg-ask px-2 font-semibold text-ask-ink" : "min-w-0 font-semibold break-words"}>{load[f] === null ? t.load.missing : show(f, load[f], lang)}</dd>
        </div>
      ))}
    </dl>
  );
}
