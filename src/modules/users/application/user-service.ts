import { PermissionAction, PermissionScope, RoleCode } from "@prisma/client";
import { prisma } from "@/shared/db/prisma";
import type { TenantContext } from "@/shared/tenant/tenant-context";
import { requirePermission } from "@/shared/rbac/permissions";
import { hashPassword } from "@/modules/identity/domain/password";
import { appendAuditEvent } from "@/modules/audit/application/audit-service";
import { z } from "zod";

export const createUserSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  roleCode: z.nativeEnum(RoleCode),
  password: z.string().min(8)
});

export async function listTenantUsers(tenant: TenantContext) {
  await requirePermission(tenant, { module: "users", action: PermissionAction.READ, scope: PermissionScope.CLINIC });

  return prisma.membership.findMany({
    where: {
      organizationId: tenant.organizationId,
      clinicId: tenant.clinicId
    },
    include: { user: true, role: true },
    orderBy: { createdAt: "asc" }
  });
}

export async function createTenantUser(
  tenant: TenantContext,
  actorUserId: string,
  requestId: string,
  input: z.infer<typeof createUserSchema>
) {
  await requirePermission(tenant, { module: "users", action: PermissionAction.CREATE, scope: PermissionScope.CLINIC });
  const data = createUserSchema.parse(input);

  const role = await prisma.role.findUniqueOrThrow({ where: { code: data.roleCode } });
  const user = await prisma.user.upsert({
    where: { email: data.email.toLowerCase() },
    update: { name: data.name },
    create: {
      email: data.email.toLowerCase(),
      name: data.name,
      passwordHash: await hashPassword(data.password)
    }
  });

  await prisma.membership.upsert({
    where: { userId_clinicId: { userId: user.id, clinicId: tenant.clinicId } },
    update: { roleId: role.id },
    create: {
      userId: user.id,
      organizationId: tenant.organizationId,
      clinicId: tenant.clinicId,
      roleId: role.id
    }
  });

  await appendAuditEvent({
    action: "USER_CREATED",
    actorUserId,
    targetUserId: user.id,
    organizationId: tenant.organizationId,
    clinicId: tenant.clinicId,
    requestId,
    module: "users",
    metadata: { email: user.email, roleCode: data.roleCode }
  });

  return user;
}
