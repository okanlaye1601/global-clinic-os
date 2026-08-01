import type { AICapabilityKey } from "@prisma/client";
import { prisma } from "@/shared/db/prisma";
import type { TenantContext } from "@/shared/tenant/tenant-context";
import { resolveAIFlag } from "@/modules/ai/domain/feature-flags";

export async function resolveFeatureFlag(tenant: TenantContext, capability: AICapabilityKey, moduleName: string, providerKey?: string) {
  const flags = await prisma.aIFeatureFlag.findMany({
    where: {
      OR: [
        { level: "GLOBAL" },
        { level: "ORGANIZATION", organizationId: tenant.organizationId },
        { level: "CLINIC", organizationId: tenant.organizationId, clinicId: tenant.clinicId },
        { level: "MODULE", organizationId: tenant.organizationId, clinicId: tenant.clinicId, module: moduleName },
        { level: "CAPABILITY", organizationId: tenant.organizationId, clinicId: tenant.clinicId, capability },
        ...(providerKey ? [{ level: "PROVIDER" as const, organizationId: tenant.organizationId, clinicId: tenant.clinicId, providerKey }] : [])
      ]
    }
  });
  return resolveAIFlag(flags);
}
