import { booksText } from "@/app/files";
import { monthOfBooks } from "../month";

export async function GET(req: Request) {
  const m = await monthOfBooks(req);
  return m ? booksText(m.books, m.t, m.lang) : new Response(null, { status: 404 });
}
