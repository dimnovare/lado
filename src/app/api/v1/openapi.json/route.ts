import { openapi } from "@/core/api";

export const GET = () => Response.json(openapi());
