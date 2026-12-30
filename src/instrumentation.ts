import type { Instrumentation } from "next";

export const onRequestError: Instrumentation.onRequestError = async (err, _, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { noteFault } = await import("@/db/faults");
  await noteFault(err, `${context.routeType} ${context.routePath}`);
};
