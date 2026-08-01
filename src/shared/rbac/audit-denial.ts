import { appendAuditEvent } from "@/modules/audit/application/audit-service";
import type { AuthenticatedSession } from "@/shared/auth/session";
import type { TenantContext } from "@/shared/tenant/tenant-context";
import { resolveRequestId } from "@/shared/logging/request-id";

export async function auditAccessDenied(
  session: AuthenticatedSession,
  tenant: TenantContext,
  module: string,
  reason: string
) {
  await appendAuditEvent({
    action: "ACCESS_DENIED",
    actorUserId: session.userId,
    organizationId: tenant.organizationId,
    clinicId: tenant.clinicId,
    requestId: await resolveRequestId(),
    module,
    metadata: { reason }
  });
}
