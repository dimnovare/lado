// Makes samples/practice-table.xlsx: an invented month of loads in the untidy form real tables have.
// Every company here is made up. The names say so: näidis, paraugs and przykład mean "sample".
import writeExcelFile from "write-excel-file/node";

const HEAD = ["Loading date", "PAS", "Supplier", "Place of loading", "Client / buyer", "Destination", "Grade", "Waste code", "Netto, t", "Transport company", "Truck No", "Trailer", "Invoice sent", "Remark"];
const S = { paper: ["Näidis Paber OÜ", "TLN"], box: ["Vana Karp OÜ (näidis)", "Tartu"], film: ["Näidis Kile OÜ", "Maardu"], riga: ["Paraugs Papīrs SIA", "Riga"], valm: ["Paraugs Karton SIA", "Valmiera"] };
const B = { mill: ["Näidis Tehas OÜ", "Kivilinn"], narva: ["Näidis Tselluloos OÜ", "Narva"], warsaw: ["Przykład Papier Sp. z o.o.", "Warszawa"], kaunas: ["Pavyzdys Plastikas UAB", "Kaunas"], riga: ["Paraugs Serviss SIA", "Rīga"] };
const G = { occ: ["Cardboard", "15 01 01"], film: ["LDPE film", "15 01 02"], news: ["Newspapers", "19 12 01"], wood: ["Pallets, wood", "15 01 03"] };
const T = { a: ["Näidis Veod OÜ", "412 BKT", "318 YTR"], b: ["Näidis Veod OÜ", "087 RSN", "554 KLM"], c: ["Paraugs Transports SIA", "LT-2290", "P 4417"] };

const loads = [
  [4, "paper", "mill", "occ", 24.35, "a"], [4, "riga", "warsaw", "occ", 23.1, "c"], [5, "film", "kaunas", "film", 18.64, "b"], [5, "box", "narva", "occ", 21.9, "a"],
  [6, "paper", "mill", "news", 24.02, "a"], [7, "valm", "riga", "occ", 19.6, "c"], [7, "film", "kaunas", "film", 19.12, "b"], [8, "paper", "riga", "occ", 22.74, "a"],
  [11, "box", "narva", "occ", 22.15, "a"], [11, "riga", "warsaw", "occ", 23.86, "c"], [12, "film", "kaunas", "film", 18.97, "b"], [12, "paper", "mill", "occ", 24.41, "a"],
  [13, "paper", "warsaw", "news", 23.3, "b"], [14, "film", "kaunas", null, 19.4, "b"], [14, "valm", "riga", "occ", 19.05, "c"], [15, "box", "narva", "occ", 243.5, "a"],
  [18, "paper", "mill", "occ", 24.2, "a"], [18, "riga", "warsaw", "occ", 23.55, "c"], [19, "film", "kaunas", "film", 18.8, "b"], [19, "paper", "riga", "occ", 22.9, null],
  [20, "box", "narva", "wood", 14.7, "a"], [21, "valm", "riga", "occ", 18.9, "c"], [21, "paper", "warsaw", "news", 23.75, "b"], [22, "film", "kaunas", "film", 19.33, "b"],
  [25, "paper", "mill", "occ", 24.6, "a"], [25, "riga", "warsaw", "occ", 23.02, "c"], [26, "box", "narva", "occ", 21.6, "a"], [27, "paper", "riga", "occ", 22.31, "a"],
  [28, "film", "kaunas", "film", 18.55, "b"], [28, "valm", "riga", "occ", 19.7, "c"],
];

const rows = loads.map(([day, s, b, g, t, v], i) => {
  const [carrier, truck, trailer] = v ? T[v] : ["Näidis Veod OÜ", null, null];
  return [{ value: new Date(Date.UTC(2027, 0, day)), type: Date, format: "dd.mm.yyyy" }, 5101 + i, ...S[s], ...B[b], G[g ?? "film"][0], g && G[g][1], t, carrier, truck, trailer, i % 3 ? "yes" : null, i === 7 ? "came late" : null];
});
const total = Array(HEAD.length).fill(null);
total[7] = "Total";
total[8] = Math.round(loads.reduce((n, l) => n + l[4], 0) * 100) / 100;

const bold = (value) => ({ value, fontWeight: "bold" });
await writeExcelFile([[bold("Loads, January 2027 (practice)")], [], HEAD.map(bold), ...rows, total], { columns: HEAD.map((h) => ({ width: Math.max(12, h.length + 3) })) }).toFile("samples/practice-table.xlsx");
console.log(`samples/practice-table.xlsx: ${rows.length} loads`);
