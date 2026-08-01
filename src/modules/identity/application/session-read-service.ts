import { requireSession } from "@/shared/auth/session";
import { resolveTenantContext } from "@/shared/tenant/tenant-context";

export async function requireAuthenticatedContext() {
  const session = await requireSession();
  const tenant = await resolveTenantContext(session);
  return { session, tenant };
}
