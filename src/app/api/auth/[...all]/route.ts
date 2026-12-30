import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/db/sign-in";

export const GET = async (req: Request) => toNextJsHandler(await auth()).GET(req);
export const POST = async (req: Request) => toNextJsHandler(await auth()).POST(req);
