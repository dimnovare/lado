import type { Metadata } from "next";
import { showCode, showDate } from "@/core/clean";
import { annexWarning, tonnes } from "@/core/forms";
import { Cell, Party, partyGaps, Sign, Tick, Val } from "@/ui/form-cells";
import { FormFrame } from "@/ui/form-frame";
import { session } from "@/app/session";
import { paperData } from "../paper-data";
import { routeOf } from "@/ui/bits";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.forms.titleAnnex });

/** The blocks and their words come from Annex VII of Regulation (EU) 2024/1157. */
export default async function Page({ params }: PageProps<"/load/[id]/annex">) {
  const { t, lang, load, extra, sides } = await paperData((await params).id), f = t.forms;
  const warn = annexWarning(load), eu = extra.basel?.startsWith("EU");
  const gaps = partyGaps(sides.arranger) + partyGaps(sides.receiver) + partyGaps(sides.carrier) + partyGaps(sides.sender) + [load.kg, load.date, load.truck, load.fromPlace, load.material, load.wasteCode, extra.basel, extra.recovery].filter((v) => !v).length;
  const road = [load.truck, load.trailer].filter(Boolean).join(" / ");
  const carrier = (letter: string, first?: boolean) => <Cell key={letter} size={4} title={`5. (${letter}) ${{ a: "First", b: "Second", c: "Third" }[letter]} carrier`}>
    <Party of={first ? sides.carrier : { name: "", card: { code: null, address: null, contact: null, phone: null, email: null } }} need={first} />
    <dl className="mt-0!"><dt>Means of transport:</dt><Val v={first && road ? `Road, ${road}` : ""} need={first} /><dt>Date of transfer:</dt><dd>{first && load.date ? showDate(load.date) : ""}</dd><dt>Signature:</dt><dd /></dl>
  </Cell>;
  return (
    <FormFrame id={load.id} lang={lang} route={routeOf(load, lang)} title={f.titleAnnex} gaps={gaps} extra={extra} keys={["arranger", "basel", "recovery", "transit", "container"]} warn={[...(warn ? [f.warn[warn]] : []), ...(eu ? [f.warn.line] : [])]}>
      <h2 className="f-title">ANNEX VII<br />Information accompanying shipments of waste referred to in Article 4(4) and (5)</h2>
      <div className="form">
        <Cell title="1. Person who arranges the shipment"><Party of={sides.arranger} need /></Cell>
        <Cell title="2. Importer/consignee"><Party of={sides.receiver} need /></Cell>
        <Cell size={4} title="3. Actual quantity"><dl><dt>Tonnes (Mg):</dt><Val v={tonnes(load.kg)} need /><dt>m³:</dt><dd /></dl></Cell>
        <Cell size={4} title="4. Actual date of shipment"><dl><dt>Date:</dt><Val v={load.date && showDate(load.date)} need /></dl></Cell>
        <Cell size={4} title="4a. Container identification number, if applicable"><dl><dt>No:</dt><dd>{extra.container}</dd></dl></Cell>
        {carrier("a", true)}{carrier("b")}{carrier("c")}
        <Cell title="6. Waste producer"><Party of={sides.sender} need /></Cell>
        <Cell title="6a. Location from which the shipment starts"><dl><dt>Address:</dt><Val v={[load.fromPlace, load.fromCountry].filter(Boolean).join(", ")} need /><dt>Name of the person responsible for this location:</dt><dd>Same as in block 6</dd></dl></Cell>
        <Cell title="7. Recovery facility / Laboratory"><p><Tick on /> Recovery facility <span className="pl-4"><Tick /> Laboratory</span></p><Party of={sides.receiver} need /></Cell>
        <Cell title="8. Recovery operation (or if appropriate disposal operation in the case of waste referred to in Article 4(5))"><dl><dt>R-code/D-code:</dt><Val v={extra.recovery} need /></dl>
          <h2 className="mt-2.5">9. Usual description of the waste</h2><dl><dt className="sr-only">Description:</dt><Val v={load.material} need /></dl></Cell>
        <Cell title="10. Waste identification (fill in relevant codes)"><dl><dt>i. Basel Annex IX:</dt><Val v={extra.basel} need /><dt>ii. OECD (if different from (i)):</dt><dd /><dt>iii. Annex IIIA:</dt><dd /><dt>iv. Annex IIIB:</dt><dd /><dt>v. EU list of wastes:</dt><Val v={load.wasteCode && showCode(load.wasteCode)} need /><dt>vi. National code:</dt><dd /><dt>vii. Other (please specify):</dt><dd /></dl></Cell>
        <Cell title="11. Countries/States concerned"><dl><dt>Export/Dispatch:</dt><dd>{load.fromCountry}</dd><dt>Transit:</dt><dd>{extra.transit}</dd><dt>Import/destination:</dt><dd>{load.toCountry}</dd></dl></Cell>
        <Cell size={12} title="12. Declaration of the person who arranges the shipment and the waste producer">
          <p>I certify that the above information is complete and correct to my best knowledge. I also certify that effective written contractual obligations have been entered into with the consignee and if applicable the facility operator and that any agreement of the competent authorities of dispatch and destination has been provided in accordance with Article 4(5):</p>
          <div className="grid grid-cols-2 gap-x-6"><Sign names={["Name of the person who arranges the shipment", "Date", "Signature"]} /><Sign names={["Producer’s name", "Date", "Signature"]} /></div>
        </Cell>
        <Cell size={12} title="13. Shipment of waste received by the consignee (if not facility)"><div className="grid grid-cols-3 gap-x-6"><Sign names={["Name"]} /><Sign names={["Date"]} /><Sign names={["Signature"]} /></div></Cell>
        <div className="f-12"><h2>To be completed by the recovery facility or by the laboratory</h2></div>
        <Cell title="14. Shipment received at recovery facility / laboratory"><p><Tick /> Recovery facility <span className="pl-4"><Tick /> Laboratory</span></p><Sign names={["Quantity received, tonnes (Mg)", "m³", "Name", "Date", "Signature"]} /></Cell>
        <Cell title="15. I certify that the recovery of the waste described above has been completed"><p><Tick /> Quantity prepared for re-use or recycled <span className="ml-4 whitespace-nowrap"><Tick /> other recovery</span></p><Sign names={["Tonnes (Mg)", "m³", "Name", "Date", "Signature"]} /></Cell>
      </div>
      <p className="mt-2">Form of Annex VII to Regulation (EU) 2024/1157. More than three carriers, or recovery operation R12 or R13: attach the additional information the regulation asks for.</p>
    </FormFrame>
  );
}
