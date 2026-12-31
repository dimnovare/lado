import { booksFile } from "@/app/files";
import { monthOfBooks } from "../month";

export async function GET(req: Request) {
  const m = await monthOfBooks(req);
  return m ? booksFile(m.books, m.t, m.lang) : new Response(null, { status: 404 });
}
