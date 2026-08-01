import type { AICapabilityKey } from "@prisma/client";
import { prisma } from "@/shared/db/prisma";
import { canAccess } from "@/shared/rbac/permissions";
import { requirePermission } from "@/shared/rbac/permissions";
import type { PatientPortalSession } from "@/shared/auth/patient-session";
import type { TenantContext } from "@/shared/tenant/tenant-context";

export async function getCopilotShellData(tenant: TenantContext) {
  const canReadAI = await canAccess(tenant.roleCode, { module: "ai", action: "READ", scope: "CLINIC" });
  if (!canReadAI) {
    return {
      allowed: false,
      providers: [],
      capabilities: [],
      recentSuggestions: [],
      recentUsage: []
    };
  }

  const [providers, capabilities, recentSuggestions, recentUsage] = await Promise.all([
    prisma.aIProvider.findMany({ orderBy: { displayName: "asc" }, select: { providerKey: true, displayName: true, status: true, active: true } }),
    prisma.aICapability.findMany({ orderBy: { capability: "asc" }, select: { capability: true, enabled: true } }),
    prisma.aISuggestion.findMany({
      where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId },
      orderBy: { createdAt: "desc" },
      take: 12,
      select: {
        id: true,
        capability: true,
        patientId: true,
        provider: true,
        model: true,
        generatedContent: true,
        finalContent: true,
        status: true,
        usefulness: true,
        sharedWithPatient: true,
        createdAt: true,
        reviewedAt: true
      }
    }),
    prisma.aIUsageRecord.findMany({
      where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: { capability: true, provider: true, outcome: true, latencyMs: true, estimatedCost: true, createdAt: true }
    })
  ]);

  const patientIds = [...new Set(recentSuggestions.map((suggestion) => suggestion.patientId).filter((patientId): patientId is string => Boolean(patientId)))];
  const patients = patientIds.length ? await prisma.patient.findMany({
    where: { id: { in: patientIds }, organizationId: tenant.organizationId, clinicId: tenant.clinicId },
    select: { id: true, firstName: true, lastName: true }
  }) : [];
  const patientNames = new Map(patients.map((patient) => [patient.id, `${patient.firstName} ${patient.lastName}`.trim()]));

  return {
    allowed: true,
    providers,
    capabilities,
    recentSuggestions: recentSuggestions.map((suggestion) => ({
      ...suggestion,
      patientName: suggestion.patientId ? patientNames.get(suggestion.patientId) ?? null : null,
      createdAt: suggestion.createdAt.toISOString(),
      reviewedAt: suggestion.reviewedAt?.toISOString() ?? null
    })),
    recentUsage: recentUsage.map((usage) => ({
      ...usage,
      estimatedCost: Number(usage.estimatedCost),
      createdAt: usage.createdAt.toISOString()
    }))
  };
}

export async function listPatientAISuggestions(tenant: TenantContext, patientId: string, capabilities: AICapabilityKey[]) {
  await requirePermission(tenant, { module: "ai", action: "READ", scope: "CLINIC" });
  return prisma.aISuggestion.findMany({
    where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, patientId, capability: { in: capabilities } },
    orderBy: { createdAt: "desc" },
    take: 8
  });
}

export async function listDashboardAISuggestions(tenant: TenantContext) {
  await requirePermission(tenant, { module: "ai", action: "READ", scope: "CLINIC" });
  return prisma.aISuggestion.findMany({
    where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, capability: "DAILY_OPERATIONAL_SUMMARY" },
    orderBy: { createdAt: "desc" },
    take: 3
  });
}

export async function listSharedTreatmentExplanationsForPortal(session: PatientPortalSession) {
  return prisma.aISuggestion.findMany({
    where: {
      organizationId: session.organizationId,
      clinicId: session.clinicId,
      patientId: session.patientId,
      capability: "TREATMENT_EXPLANATION",
      sharedWithPatient: true,
      status: { in: ["ACCEPTED_UNCHANGED", "ACCEPTED_MODIFIED"] }
    },
    orderBy: { sharedWithPatientAt: "desc" },
    take: 6
  });
}
