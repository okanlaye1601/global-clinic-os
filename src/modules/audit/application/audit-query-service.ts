import { PermissionAction, PermissionScope } from "@prisma/client";
import { prisma } from "@/shared/db/prisma";
import type { TenantContext } from "@/shared/tenant/tenant-context";
import { requirePermission } from "@/shared/rbac/permissions";

export async function listAuditEvents(tenant: TenantContext) {
  await requirePermission(tenant, { module: "audit", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  return prisma.auditEvent.findMany({
    where: {
      organizationId: tenant.organizationId,
      clinicId: tenant.clinicId
    },
    include: { actorUser: true, targetUser: true },
    orderBy: { createdAt: "desc" },
    take: 100
  });
}
