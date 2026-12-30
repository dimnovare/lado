import fs from "node:fs/promises";
import path from "node:path";

/** The little program for a scale computer or a scanner folder. */
export async function GET() {
  return new Response(await fs.readFile(path.join(process.cwd(), "helper", "lado-folder.ps1")), { headers: { "content-type": "text/plain; charset=utf-8", "content-disposition": 'attachment; filename="lado-folder.ps1"', "cache-control": "no-store" } });
}
