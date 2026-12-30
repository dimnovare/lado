// Loaded before the server in test/hosted.mjs. Keeps letters in a file instead of sending them, and lets nothing else out.
import fs from "node:fs";

const real = globalThis.fetch;
globalThis.fetch = async (to, init) => {
  const url = new URL(typeof to === "string" || to instanceof URL ? to : to.url);
  if (url.hostname === "localhost" || url.hostname === "127.0.0.1") return real(to, init);
  if (url.hostname === "api.resend.com") { const m = JSON.parse(init.body); fs.appendFileSync(process.env.LETTERS, `${JSON.stringify({ to: m.to[0], subject: m.subject })}\n`); return Response.json({ id: "test" }); }
  throw new Error(`the test lets nothing out to ${url.hostname}`);
};
