import { PermissionAction, PermissionScope } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/shared/db/prisma";
import type { AuthenticatedSession } from "@/shared/auth/session";
import type { TenantContext } from "@/shared/tenant/tenant-context";
import { requirePermission } from "@/shared/rbac/permissions";
import { appendAuditEvent } from "@/modules/audit/application/audit-service";

export const createClinicSchema = z.object({
  name: z.string().min(2),
  slug: z.string().min(2).regex(/^[a-z0-9-]+$/)
});

export async function listAvailableTenants(session: AuthenticatedSession) {
  return prisma.membership.findMany({
    where: { userId: session.userId, status: "ACTIVE" },
    include: { organization: true, clinic: true, role: true },
    orderBy: { createdAt: "asc" }
  });
}

export async function listOrganizationClinics(tenant: TenantContext) {
  await requirePermission(tenant, { module: "tenancy", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  return prisma.clinic.findMany({
    where: { organizationId: tenant.organizationId },
    orderBy: { createdAt: "asc" }
  });
}

export async function createClinic(
  tenant: TenantContext,
  actorUserId: string,
  requestId: string,
  input: z.infer<typeof createClinicSchema>
) {
  await requirePermission(tenant, { module: "tenancy", action: PermissionAction.CREATE, scope: PermissionScope.ORGANIZATION });
  const data = createClinicSchema.parse(input);
  const clinic = await prisma.clinic.create({
    data: {
      organizationId: tenant.organizationId,
      name: data.name,
      slug: data.slug
    }
  });

  await appendAuditEvent({
    action: "TENANT_CHANGED",
    actorUserId,
    organizationId: tenant.organizationId,
    clinicId: clinic.id,
    requestId,
    module: "tenancy",
    metadata: { createdClinic: clinic.slug }
  });

  return clinic;
}
