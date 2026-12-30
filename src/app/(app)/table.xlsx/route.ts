import { allLoadsFile } from "@/app/files";
import { companyLoads, session } from "@/app/session";

export async function GET() {
  const [{ t, lang }, loads] = await Promise.all([session(), companyLoads()]);
  return allLoadsFile(loads, t, lang);
}
