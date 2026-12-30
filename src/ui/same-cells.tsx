import { KIND, type FieldKey } from "@/core/fields";
import { LANGS, type Lang } from "@/text";

const ASKED: FieldKey[] = ["sender", "receiver", "fromPlace", "fromCountry", "toPlace", "toCountry", "material", "wasteCode", "carrier", "truck"];
/** What can be the same in every row and is not in the file. A country is asked only when there is no place to tell it from. */
export const sameFields = (used: (string | null)[]) => ASKED.filter((f) => !used.includes(f) && !(f === "fromCountry" && used.includes("fromPlace")) && !(f === "toCountry" && used.includes("toPlace")));

export function SameCells({ fields, values, bad, countries, lang, onChange }: { fields: FieldKey[]; values: Partial<Record<string, string>>; bad: FieldKey[]; countries: [string, string][]; lang: Lang; onChange: (f: FieldKey, v: string) => void }) {
  const t = LANGS[lang];
  return (
    <div className="note">
      {fields.map((f) => {
        const wrong = bad.includes(f), set = { id: `s-${f}`, value: values[f] ?? "", "aria-invalid": wrong, "aria-describedby": wrong ? `s-${f}-n` : undefined };
        return (
          <div key={f} className={`cell cell-6 cell-wide ${wrong ? "is-bad" : ""}`}>
            <label htmlFor={`s-${f}`}>{t.field[f]}</label>
            {KIND[f] === "country"
              ? <select {...set} onChange={(e) => onChange(f, e.target.value)}><option value="" />{countries.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
              : <input {...set} autoComplete="off" onChange={(e) => onChange(f, e.target.value)} />}
            {wrong && <p id={`s-${f}-n`} className="cell-says">{t.ask.badHint[KIND[f]] || t.ask.bad}</p>}
          </div>
        );
      })}
      {fields.length % 2 === 1 && <div className="cell cell-6 max-md:hidden" aria-hidden="true" />}
    </div>
  );
}
