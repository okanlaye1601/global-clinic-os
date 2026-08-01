import type { AICapabilityKey, AIProviderStatus } from "@prisma/client";
import { prisma } from "@/shared/db/prisma";
import { requirePermission } from "@/shared/rbac/permissions";
import type { TenantContext } from "@/shared/tenant/tenant-context";

export async function getAISettingsDashboard(tenant: TenantContext) {
  await requirePermission(tenant, { module: "ai", action: "READ", scope: "CLINIC" });
  const [providers, capabilities, flags, prompts, usage, limits, suggestions, audit] = await Promise.all([
    prisma.aIProvider.findMany({ orderBy: { displayName: "asc" } }),
    prisma.aICapability.findMany({ orderBy: { capability: "asc" } }),
    prisma.aIFeatureFlag.findMany({
      where: { OR: [{ level: "GLOBAL" }, { organizationId: tenant.organizationId }, { organizationId: tenant.organizationId, clinicId: tenant.clinicId }] },
      orderBy: [{ level: "asc" }, { updatedAt: "desc" }]
    }),
    prisma.aIPromptVersion.findMany({ where: { OR: [{ organizationId: null }, { organizationId: tenant.organizationId }] }, orderBy: [{ capability: "asc" }, { version: "desc" }] }),
    prisma.aIUsageRecord.findMany({ where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId }, orderBy: { createdAt: "desc" }, take: 25 }),
    prisma.aIUsageLimit.findMany({ where: { organizationId: tenant.organizationId, OR: [{ clinicId: tenant.clinicId }, { clinicId: null }] }, orderBy: { updatedAt: "desc" } }),
    prisma.aISuggestion.findMany({ where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId }, orderBy: { createdAt: "desc" }, take: 10 }),
    prisma.auditEvent.findMany({ where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, module: "ai" }, orderBy: { createdAt: "desc" }, take: 12 })
  ]);
  return { providers, capabilities, flags, prompts, usage, limits, suggestions, audit };
}

export async function setAICapabilityEnabled(tenant: TenantContext, capability: AICapabilityKey, enabled: boolean) {
  await requirePermission(tenant, { module: "ai", action: "MANAGE", scope: "CLINIC" });
  return prisma.aICapability.update({ where: { capability }, data: { enabled } });
}

export async function setProviderStatus(tenant: TenantContext, providerKey: string, status: AIProviderStatus, active: boolean) {
  await requirePermission(tenant, { module: "ai", action: "MANAGE", scope: "CLINIC" });
  return prisma.aIProvider.update({ where: { providerKey }, data: { status, active } });
}

export async function upsertCapabilityFlag(tenant: TenantContext, capability: AICapabilityKey, enabled: boolean, providerPrimary = "mock") {
  await requirePermission(tenant, { module: "ai", action: "MANAGE", scope: "CLINIC" });
  const current = await prisma.aIFeatureFlag.findFirst({
    where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, level: "CAPABILITY", capability }
  });
  if (current) {
    return prisma.aIFeatureFlag.update({ where: { id: current.id }, data: { mode: enabled ? "ENABLED" : "DISABLED", providerPrimary } });
  }
  return prisma.aIFeatureFlag.create({
    data: {
      organizationId: tenant.organizationId,
      clinicId: tenant.clinicId,
      level: "CAPABILITY",
      capability,
      mode: enabled ? "ENABLED" : "DISABLED",
      providerPrimary
    }
  });
}
