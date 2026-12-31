import type { Metadata } from "next";
import { showCode, showDate } from "@/core/clean";
import type { Side } from "@/core/forms";
import { Cell, Sign, Val } from "@/ui/form-cells";
import { FormFrame } from "@/ui/form-frame";
import { session } from "@/app/session";
import { paperData } from "../paper-data";
import { routeOf } from "@/ui/bits";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await session()).t.forms.titleCmr });

const kilos = (n: number | null) => (n === null ? "" : n.toLocaleString("en-GB").replaceAll(",", " "));

/** The numbers are those of the usual consignment note. The layout is our own. */
export default async function Page({ params }: PageProps<"/load/[id]/cmr">) {
  const { t, lang, load, extra, sides } = await paperData((await params).id), f = t.forms;
  const who = (s: Side) => <dl><dt>Name:</dt><Val v={s.name} need /><dt>Address:</dt><Val v={s.card.address} need /></dl>;
  const gaps = [sides.arranger, sides.receiver, sides.carrier].flatMap((s) => [s.name, s.card.address]).concat([load.toPlace, load.fromPlace, load.date, load.material, load.truck, extra.packing ?? null] as string[]).filter((v) => !v).length + (load.kg === null ? 1 : 0);
  const gross = load.gross !== null && load.tare !== null;
  return (
    <FormFrame id={load.id} lang={lang} route={routeOf(load, lang)} title={f.titleCmr} gaps={gaps} extra={extra} keys={["arranger", "packing", "packages", "container"]} warn={[]}>
      <div className="flex justify-between gap-6"><h2 className="f-title">International consignment note (CMR)</h2><p>No <b>{load.ref}</b></p></div>
      <div className="form">
        <Cell title="1. Sender (name, address, country)">{who(sides.arranger)}</Cell>
        <Cell title="6. Carrier (name, address, country)">{who(sides.carrier)}</Cell>
        <Cell title="2. Consignee (name, address, country)">{who(sides.receiver)}</Cell>
        <Cell title="7. Successive carriers"><Sign names={["Name", "Address"]} /></Cell>
        <Cell title="3. Taking over the goods"><dl><dt>Place, country:</dt><Val v={[load.fromPlace, load.fromCountry].filter(Boolean).join(", ")} need /><dt>Date:</dt><Val v={load.date && showDate(load.date)} need />{sides.sender.name !== sides.arranger.name && <><dt>Loaded at:</dt><dd>{sides.sender.name}</dd></>}</dl></Cell>
        <Cell title="8. Carrier’s reservations and observations" />
        <Cell title="4. Delivery of the goods"><dl><dt>Place, country:</dt><Val v={[load.toPlace, load.toCountry].filter(Boolean).join(", ")} need /></dl></Cell>
        <Cell title="9. Documents handed to the carrier"><p>Annex VII{load.ticket ? `, weighing ticket ${load.ticket}` : ""}</p></Cell>
        <Cell size={12} title="5. Sender’s instructions"><p>Waste for recovery. Annex VII travels with the goods.</p></Cell>
        <Cell size={3} title="10. Marks and numbers"><p>{extra.container}</p></Cell>
        <Cell size={3} title="11. Number of packages"><p>{extra.packages}</p></Cell>
        <Cell size={3} title="12. Method of packing"><dl><dt className="sr-only">Packing:</dt><Val v={extra.packing} need /></dl></Cell>
        <Cell size={3} title="15. Volume, m³" />
        <Cell size={8} title="13. Nature of the goods"><dl><dt className="sr-only">Goods:</dt><Val v={load.material} need /></dl><p>{load.wasteCode && `EU list of wastes ${showCode(load.wasteCode)}`}</p></Cell>
        <Cell size={4} title="14. Weight, kg"><dl><dt>Net:</dt><Val v={kilos(load.kg)} need />{gross && <><dt>Full truck:</dt><dd>{kilos(load.gross)}</dd><dt>Empty truck:</dt><dd>{kilos(load.tare)}</dd></>}</dl></Cell>
        <Cell title="16. Special agreements" /><Cell title="17. To be paid by" />
        <Cell title="18. Other useful particulars"><dl><dt>Truck:</dt><Val v={load.truck} need /><dt>Trailer:</dt><dd>{load.trailer}</dd></dl></Cell>
        <Cell title="19. Cash on delivery" />
        <Cell size={12} title="20."><p>This carriage is subject, notwithstanding any clause to the contrary, to the Convention on the Contract for the International Carriage of Goods by Road (CMR).</p></Cell>
        <Cell size={12} title="21. Established in, on"><dl><dt>Place, date:</dt><dd /></dl></Cell>
        <Cell size={4} title="22. Signature and stamp of the sender"><div className="h-[64px]" /></Cell>
        <Cell size={4} title="23. Signature and stamp of the carrier"><div className="h-[64px]" /></Cell>
        <Cell size={4} title="24. Goods received"><Sign names={["Place, date", "Signature, stamp"]} /></Cell>
      </div>
      <p className="mt-2">Three originals are signed: one for the sender, one travels with the goods, one for the carrier.</p>
    </FormFrame>
  );
}
