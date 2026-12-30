import { createMcpHandler } from "mcp-handler";
import { db } from "@/db";
import { ASSISTANT_INFO, ASSISTANT_RULES, setUp } from "@/db/assistant";
import { caller, noKey } from "../v1/door";

/** The door for assistant programs, by the common Model Context Protocol. The key decides which company they see and whether they may fill in. */
async function door(req: Request) {
  const who = await caller(req, "look", "help");
  if (!who) return noKey();
  const base = await db();
  return createMcpHandler((server) => setUp(server, base, who), { serverInfo: ASSISTANT_INFO, instructions: ASSISTANT_RULES })(req);
}
export { door as GET, door as POST, door as DELETE };
