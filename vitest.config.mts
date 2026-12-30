// With LADO_TEST_PG (the address of a Postgres for tests) the same tests run on a real Postgres instead of the small one inside LADO.
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { ...(process.env.LADO_TEST_PG && { "@/db/open": fileURLToPath(new URL("./test/open-pg.ts", import.meta.url)) }), "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { include: ["test/**/*.test.ts"], setupFiles: ["test/no-network.ts"] },
});
