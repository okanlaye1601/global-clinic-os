import { Prisma, type AICapabilityKey, type AISuggestionStatus } from "@prisma/client";
import { prisma } from "@/shared/db/prisma";
import { AccessDeniedError, NotFoundError } from "@/shared/errors/app-error";
import type { TenantContext } from "@/shared/tenant/tenant-context";

export async function createAISuggestion(input: {
  tenant: TenantContext;
  patientId?: string;
  capability: AICapabilityKey;
  provider: string;
  model: string;
  promptVersion: number;
  contextReference: Record<string, unknown>;
  generatedContent: string;
  requestedById: string;
  sourceInput?: Record<string, string>;
}) {
  return prisma.aISuggestion.create({
    data: {
      organizationId: input.tenant.organizationId,
      clinicId: input.tenant.clinicId,
      patientId: input.patientId,
      capability: input.capability,
      provider: input.provider,
      model: input.model,
      promptVersion: input.promptVersion,
      contextReference: input.contextReference as Prisma.InputJsonObject,
      generatedContent: input.generatedContent,
      requestedById: input.requestedById,
      sourceInput: input.sourceInput as Prisma.InputJsonObject | undefined
    }
  });
}

export async function markAISuggestionUseful(tenant: TenantContext, suggestionId: string, usefulness: "useful" | "not_useful") {
  const suggestion = await prisma.aISuggestion.findFirst({ where: { id: suggestionId, organizationId: tenant.organizationId, clinicId: tenant.clinicId } });
  if (!suggestion) throw new NotFoundError("Sugerencia IA no encontrada");
  return prisma.aISuggestion.update({ where: { id: suggestion.id }, data: { usefulness } });
}

export async function shareAISuggestionWithPatient(tenant: TenantContext, suggestionId: string, userId: string) {
  const suggestion = await prisma.aISuggestion.findFirst({ where: { id: suggestionId, organizationId: tenant.organizationId, clinicId: tenant.clinicId } });
  if (!suggestion) throw new NotFoundError("Sugerencia IA no encontrada");
  if (suggestion.capability !== "TREATMENT_EXPLANATION") throw new AccessDeniedError("Solo explicaciones de tratamiento pueden compartirse en el portal");
  if (!["ACCEPTED_UNCHANGED", "ACCEPTED_MODIFIED"].includes(suggestion.status)) throw new AccessDeniedError("Solo una sugerencia aprobada puede compartirse");
  return prisma.aISuggestion.update({
    where: { id: suggestion.id },
    data: { sharedWithPatient: true, sharedWithPatientAt: new Date(), reviewedById: suggestion.reviewedById ?? userId }
  });
}

export async function reviewAISuggestion(tenant: TenantContext, suggestionId: string, reviewedById: string, status: Extract<AISuggestionStatus, "ACCEPTED_UNCHANGED" | "ACCEPTED_MODIFIED" | "REJECTED">, finalContent?: string) {
  const suggestion = await prisma.aISuggestion.findFirst({
    where: { id: suggestionId, organizationId: tenant.organizationId, clinicId: tenant.clinicId }
  });
  if (!suggestion) throw new NotFoundError("Sugerencia IA no encontrada");
  if (suggestion.status !== "SUGGESTED") throw new AccessDeniedError("La sugerencia IA ya fue revisada");
  if (status === "ACCEPTED_MODIFIED" && !finalContent?.trim()) throw new AccessDeniedError("La aceptacion modificada requiere contenido final");
  return prisma.aISuggestion.update({
    where: { id: suggestion.id },
    data: {
      status,
      reviewedById,
      finalContent: status === "ACCEPTED_UNCHANGED" ? suggestion.generatedContent : finalContent ?? null,
      reviewedAt: new Date()
    }
  });
}
