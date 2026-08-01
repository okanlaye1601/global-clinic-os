import type { AICapabilityKey, AIUsageOutcome } from "@prisma/client";
import { Prisma } from "@prisma/client";
import { prisma } from "@/shared/db/prisma";
import type { TenantContext } from "@/shared/tenant/tenant-context";
import { aiUsagePeriod, evaluateUsageLimit } from "@/modules/ai/domain/usage";

export async function assertUsageAllowed(tenant: TenantContext, capability: AICapabilityKey) {
  const period = aiUsagePeriod();
  const [limit, used] = await Promise.all([
    prisma.aIUsageLimit.findFirst({
      where: {
        organizationId: tenant.organizationId,
        active: true,
        OR: [
          { scope: "CAPABILITY", capability },
          { scope: "CLINIC", clinicId: tenant.clinicId },
          { scope: "ORGANIZATION", clinicId: null }
        ]
      },
      orderBy: [{ scope: "desc" }, { updatedAt: "desc" }]
    }),
    prisma.aIUsageRecord.aggregate({
      where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, capability, period },
      _sum: { requests: true }
    })
  ]);
  if (!limit) return { level: "ok" as const, currentRequests: used._sum.requests ?? 0 };
  const result = evaluateUsageLimit({ currentRequests: used._sum.requests ?? 0, softLimit: limit.softLimit, hardLimit: limit.hardLimit });
  return { ...result, currentRequests: used._sum.requests ?? 0, limit };
}

export async function recordAIUsage(input: {
  tenant: TenantContext;
  userId: string;
  capability: AICapabilityKey;
  provider: string;
  model: string;
  inputUnits: number;
  outputUnits: number;
  estimatedCost: number;
  latencyMs: number;
  outcome: AIUsageOutcome;
  fallbackUsed?: boolean;
  suggestionId?: string;
  errorCategory?: string;
}) {
  return prisma.aIUsageRecord.create({
    data: {
      organizationId: input.tenant.organizationId,
      clinicId: input.tenant.clinicId,
      userId: input.userId,
      capability: input.capability,
      provider: input.provider,
      model: input.model,
      period: aiUsagePeriod(),
      inputUnits: input.inputUnits,
      outputUnits: input.outputUnits,
      estimatedCost: new Prisma.Decimal(input.estimatedCost),
      latencyMs: input.latencyMs,
      outcome: input.outcome,
      fallbackUsed: input.fallbackUsed ?? false,
      suggestionId: input.suggestionId,
      errorCategory: input.errorCategory
    }
  });
}
