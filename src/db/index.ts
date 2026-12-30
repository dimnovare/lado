import "server-only";
import path from "node:path";
import { open, openHosted, type Db } from "./open";

// Online the data lives in a hosted Postgres. On this computer it lives in .data and never leaves it.
const kept = globalThis as unknown as { ladoDb?: Promise<Db> };
export const db = () => (kept.ladoDb ??= process.env.DATABASE_URL ? Promise.resolve(openHosted(process.env.DATABASE_URL)) : open(process.env.LADO_DATA ?? path.join(process.cwd(), ".data")));
