import { PermissionAction, PermissionScope } from "@prisma/client";
import { prisma } from "@/shared/db/prisma";
import type { TenantContext } from "@/shared/tenant/tenant-context";
import { requirePermission } from "@/shared/rbac/permissions";

export async function listRolesAndPermissions(tenant: TenantContext) {
  await requirePermission(tenant, { module: "users", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  return prisma.role.findMany({
    include: {
      permissions: {
        include: { permission: true },
        orderBy: { permission: { module: "asc" } }
      }
    },
    orderBy: { name: "asc" }
  });
}
