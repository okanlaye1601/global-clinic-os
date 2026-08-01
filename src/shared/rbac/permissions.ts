import { PermissionAction, PermissionScope, RoleCode } from "@prisma/client";
import { prisma } from "@/shared/db/prisma";
import { AccessDeniedError } from "@/shared/errors/app-error";
import type { TenantContext } from "@/shared/tenant/tenant-context";

export type PermissionCheck = {
  module: string;
  action: PermissionAction;
  scope?: PermissionScope;
};

export async function canAccess(roleCode: string, check: PermissionCheck) {
  if (!Object.values(RoleCode).includes(roleCode as RoleCode)) return false;

  const permission = await prisma.rolePermission.findFirst({
    where: {
      role: { code: roleCode as RoleCode },
      permission: {
        module: check.module,
        action: { in: [check.action, "MANAGE"] },
        ...(check.scope ? { scope: { in: check.scope === PermissionScope.CLINIC ? [PermissionScope.CLINIC, PermissionScope.ORGANIZATION] : [check.scope] } } : {})
      }
    }
  });

  return Boolean(permission);
}

export async function getRolePermissionSet(roleCode: string) {
  if (!Object.values(RoleCode).includes(roleCode as RoleCode)) return new Set<string>();
  const permissions = await prisma.rolePermission.findMany({
    where: { role: { code: roleCode as RoleCode } },
    select: { permission: { select: { module: true, action: true, scope: true } } }
  });
  return new Set(permissions.map(({ permission }) => `${permission.module}:${permission.action}:${permission.scope}`));
}

export function hasPermission(permissionSet: Set<string>, check: PermissionCheck) {
  const scope = check.scope ?? PermissionScope.CLINIC;
  return permissionSet.has(`${check.module}:${check.action}:${scope}`) ||
    permissionSet.has(`${check.module}:MANAGE:${scope}`) ||
    (scope === PermissionScope.CLINIC && (permissionSet.has(`${check.module}:${check.action}:${PermissionScope.ORGANIZATION}`) || permissionSet.has(`${check.module}:MANAGE:${PermissionScope.ORGANIZATION}`)));
}

export async function requirePermission(tenant: TenantContext, check: PermissionCheck) {
  const allowed = await canAccess(tenant.roleCode, check);
  if (!allowed) {
    throw new AccessDeniedError(`Permiso requerido: ${check.module}:${check.action}`);
  }
}
