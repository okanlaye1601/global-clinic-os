import { prisma } from "@/shared/db/prisma";
import { AccessDeniedError } from "@/shared/errors/app-error";
import type { AuthenticatedSession } from "@/shared/auth/session";

export type TenantContext = {
  organizationId: string;
  clinicId: string;
  membershipId: string;
  roleCode: string;
};

export async function resolveTenantContext(session: AuthenticatedSession): Promise<TenantContext> {
  const membership = await prisma.membership.findFirst({
    where: {
      userId: session.userId,
      organizationId: session.organizationId,
      clinicId: session.clinicId,
      status: "ACTIVE",
      clinic: { organizationId: session.organizationId }
    },
    include: { role: true }
  });

  if (!membership) {
    throw new AccessDeniedError("Tenant activo invalido para el usuario autenticado");
  }

  return {
    organizationId: membership.organizationId,
    clinicId: membership.clinicId,
    membershipId: membership.id,
    roleCode: membership.role.code
  };
}

export function assertSameTenant(resourceClinicId: string, tenant: TenantContext) {
  if (resourceClinicId !== tenant.clinicId) {
    throw new AccessDeniedError("El recurso no pertenece al tenant activo");
  }
}
