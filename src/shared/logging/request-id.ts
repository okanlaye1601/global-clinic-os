import { randomUUID } from "crypto";
import { headers } from "next/headers";

export async function resolveRequestId() {
  const incoming = (await headers()).get("x-request-id");
  return incoming ?? randomUUID();
}
