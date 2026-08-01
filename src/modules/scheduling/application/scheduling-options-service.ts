import { prisma } from "@/shared/db/prisma";
import type { TenantContext } from "@/shared/tenant/tenant-context";

export async function getSchedulingOptions(tenant: TenantContext) {
  const [clinic, patients, professionals] = await Promise.all([
    prisma.clinic.findFirstOrThrow({ where: { id: tenant.clinicId, organizationId: tenant.organizationId } }),
    prisma.patient.findMany({
      where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, status: "ACTIVE" },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }]
    }),
    prisma.user.findMany({
      where: {
        status: "ACTIVE",
        memberships: {
          some: {
            organizationId: tenant.organizationId,
            clinicId: tenant.clinicId,
            status: "ACTIVE",
            role: { code: "PROFESSIONAL" }
          }
        }
      },
      orderBy: { name: "asc" }
    })
  ]);

  return { clinic, patients, professionals };
}
