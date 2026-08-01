"use server";

import { revalidatePath } from "next/cache";
import type { AICapabilityKey, AIProviderStatus, AISuggestionStatus } from "@prisma/client";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { appendAuditEvent } from "@/modules/audit/application/audit-service";
import { setAICapabilityEnabled, setProviderStatus, upsertCapabilityFlag } from "@/modules/ai/application/ai-settings-service";
import { runAIOrchestrator } from "@/modules/ai/application/orchestrator";
import { markAISuggestionUseful, reviewAISuggestion, shareAISuggestionWithPatient } from "@/modules/ai/application/suggestion-service";
import { copilotActions, type CopilotIntent } from "@/modules/ai/domain/copilot-ui";
import { addClinicalEvolutionNoteFromAI } from "@/modules/clinical/application/clinical-record-service";
import { resolveRequestId } from "@/shared/logging/request-id";

export async function toggleAICapabilityAction(formData: FormData) {
  const capability = String(formData.get("capability")) as AICapabilityKey;
  const enabled = String(formData.get("enabled")) === "true";
  const { session, tenant } = await requireAuthenticatedContext();
  await setAICapabilityEnabled(tenant, capability, enabled);
  await upsertCapabilityFlag(tenant, capability, enabled);
  await appendAuditEvent({ action: "AI_FEATURE_FLAG_CHANGED", actorUserId: session.userId, organizationId: tenant.organizationId, clinicId: tenant.clinicId, requestId: await resolveRequestId(), module: "ai", metadata: { capability, enabled } });
  revalidatePath("/ai-settings");
}

export async function updateAIProviderAction(formData: FormData) {
  const providerKey = String(formData.get("providerKey"));
  const status = String(formData.get("status")) as AIProviderStatus;
  const active = String(formData.get("active")) === "true";
  const { session, tenant } = await requireAuthenticatedContext();
  await setProviderStatus(tenant, providerKey, status, active);
  await appendAuditEvent({ action: "AI_PROVIDER_STATUS_CHANGED", actorUserId: session.userId, organizationId: tenant.organizationId, clinicId: tenant.clinicId, requestId: await resolveRequestId(), module: "ai", metadata: { providerKey, status, active } });
  revalidatePath("/ai-settings");
}

export async function runInternalAITestAction(formData: FormData) {
  const capability = String(formData.get("capability")) as AICapabilityKey;
  const patientId = String(formData.get("patientId") ?? "") || undefined;
  const { session, tenant } = await requireAuthenticatedContext();
  await runAIOrchestrator({
    capability,
    tenant,
    user: { userId: session.userId, roleCode: session.roleCode },
    requestId: await resolveRequestId(),
    resourceIds: { patientId },
    metadata: { source: "ai-settings-test" }
  });
  revalidatePath("/ai-settings");
}

export async function reviewAISuggestionAction(formData: FormData) {
  const suggestionId = String(formData.get("suggestionId"));
  const status = String(formData.get("status")) as Extract<AISuggestionStatus, "ACCEPTED_UNCHANGED" | "ACCEPTED_MODIFIED" | "REJECTED">;
  const finalContent = String(formData.get("finalContent") ?? "");
  const { session, tenant } = await requireAuthenticatedContext();
  const suggestion = await reviewAISuggestion(tenant, suggestionId, session.userId, status, finalContent);
  const action = status === "REJECTED" ? "AI_SUGGESTION_REJECTED" : status === "ACCEPTED_MODIFIED" ? "AI_SUGGESTION_MODIFIED" : "AI_SUGGESTION_ACCEPTED";
  await appendAuditEvent({ action, actorUserId: session.userId, organizationId: tenant.organizationId, clinicId: tenant.clinicId, requestId: await resolveRequestId(), module: "ai", metadata: { suggestionId: suggestion.id, status } });
  revalidatePath("/ai-settings");
}

export async function generateClinicalSummaryAction(patientId: string) {
  const { session, tenant } = await requireAuthenticatedContext();
  await runAIOrchestrator({ capability: "CLINICAL_SUMMARY", tenant, user: { userId: session.userId, roleCode: session.roleCode }, requestId: await resolveRequestId(), resourceIds: { patientId }, metadata: { source: "clinical-record" } });
  revalidatePath(`/patients/${patientId}/clinical`);
}

export async function generateEvolutionDraftAction(patientId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  await runAIOrchestrator({
    capability: "EVOLUTION_DRAFT",
    tenant,
    user: { userId: session.userId, roleCode: session.roleCode },
    requestId: await resolveRequestId(),
    resourceIds: { patientId },
    humanInput: {
      professionalNotes: String(formData.get("professionalNotes") ?? ""),
      visitReason: String(formData.get("visitReason") ?? ""),
      desiredRecord: String(formData.get("desiredRecord") ?? "")
    },
    metadata: { source: "clinical-evolution" }
  });
  revalidatePath(`/patients/${patientId}/clinical`);
}

export async function generateTreatmentExplanationAction(patientId: string, treatmentPlanId: string) {
  const { session, tenant } = await requireAuthenticatedContext();
  await runAIOrchestrator({ capability: "TREATMENT_EXPLANATION", tenant, user: { userId: session.userId, roleCode: session.roleCode }, requestId: await resolveRequestId(), resourceIds: { patientId, treatmentPlanId }, metadata: { source: "treatment-plan" } });
  revalidatePath(`/patients/${patientId}/treatments/${treatmentPlanId}`);
}

export async function generateDailySummaryAction() {
  const { session, tenant } = await requireAuthenticatedContext();
  await runAIOrchestrator({ capability: "DAILY_OPERATIONAL_SUMMARY", tenant, user: { userId: session.userId, roleCode: session.roleCode }, requestId: await resolveRequestId(), metadata: { source: "dashboard" } });
  revalidatePath("/dashboard");
}

export async function generateDocumentDraftAction(patientId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  await runAIOrchestrator({
    capability: "DOCUMENT_DRAFT",
    tenant,
    user: { userId: session.userId, roleCode: session.roleCode },
    requestId: await resolveRequestId(),
    resourceIds: { patientId },
    humanInput: {
      templateContent: String(formData.get("templateContent") ?? ""),
      allowedVariables: String(formData.get("allowedVariables") ?? ""),
      documentCategory: String(formData.get("documentCategory") ?? ""),
      tone: String(formData.get("tone") ?? ""),
      draftGoal: String(formData.get("draftGoal") ?? "")
    },
    metadata: { source: "documents" }
  });
  revalidatePath(`/patients/${patientId}/documents`);
}

export async function reviewAISuggestionForPatientAction(patientId: string, formData: FormData) {
  const suggestionId = String(formData.get("suggestionId"));
  const status = String(formData.get("status")) as "ACCEPTED_UNCHANGED" | "ACCEPTED_MODIFIED" | "REJECTED";
  const finalContent = String(formData.get("finalContent") ?? "");
  const { session, tenant } = await requireAuthenticatedContext();
  const requestId = await resolveRequestId();
  const suggestion = await reviewAISuggestion(tenant, suggestionId, session.userId, status, finalContent);
  const action = status === "REJECTED" ? "AI_SUGGESTION_REJECTED" : status === "ACCEPTED_MODIFIED" ? "AI_SUGGESTION_MODIFIED" : "AI_SUGGESTION_ACCEPTED";
  await appendAuditEvent({ action, actorUserId: session.userId, organizationId: tenant.organizationId, clinicId: tenant.clinicId, requestId, module: "ai", metadata: { suggestionId: suggestion.id, status } });
  if (suggestion.capability === "EVOLUTION_DRAFT" && status !== "REJECTED") {
    const note = suggestion.finalContent ?? suggestion.generatedContent;
    await addClinicalEvolutionNoteFromAI(tenant, session.userId, requestId, patientId, { note }, suggestion.id);
  }
  revalidatePath(`/patients/${patientId}/clinical`);
  revalidatePath(`/patients/${patientId}/treatments`);
  revalidatePath(`/patients/${patientId}/documents`);
}

export async function feedbackAISuggestionAction(patientId: string, formData: FormData) {
  const { tenant } = await requireAuthenticatedContext();
  await markAISuggestionUseful(tenant, String(formData.get("suggestionId")), String(formData.get("usefulness")) === "useful" ? "useful" : "not_useful");
  revalidatePath(`/patients/${patientId}/clinical`);
}

export async function shareTreatmentExplanationAction(patientId: string, treatmentPlanId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  const suggestion = await shareAISuggestionWithPatient(tenant, String(formData.get("suggestionId")), session.userId);
  await appendAuditEvent({ action: "AI_CONTENT_SHARED_WITH_PATIENT", actorUserId: session.userId, organizationId: tenant.organizationId, clinicId: tenant.clinicId, requestId: await resolveRequestId(), module: "ai", metadata: { suggestionId: suggestion.id, capability: suggestion.capability } });
  revalidatePath(`/patients/${patientId}/treatments/${treatmentPlanId}`);
  revalidatePath("/portal");
}

export async function runContextualCopilotAction(formData: FormData) {
  const intent = String(formData.get("intent")) as CopilotIntent;
  const pathname = String(formData.get("pathname") ?? "/dashboard");
  const patientId = String(formData.get("patientId") ?? "") || undefined;
  const treatmentPlanId = String(formData.get("treatmentPlanId") ?? "") || undefined;
  const inputText = String(formData.get("inputText") ?? "").trim().slice(0, 1200);
  const action = copilotActions[intent];
  if (!action) throw new Error("Esta accion todavia no esta disponible en el Copilot.");

  const { session, tenant } = await requireAuthenticatedContext();
  const common = {
    capability: action.capability,
    tenant,
    user: { userId: session.userId, roleCode: session.roleCode },
    requestId: await resolveRequestId(),
    resourceIds: { patientId, treatmentPlanId },
    metadata: { source: "copilot-ui", pathname, intent }
  };

  if (intent === "evolution_draft") {
    await runAIOrchestrator({
      ...common,
      capability: "EVOLUTION_DRAFT",
      humanInput: { professionalNotes: inputText, visitReason: "Consulta desde Copilot", desiredRecord: inputText }
    });
  } else if (intent === "document_draft") {
    await runAIOrchestrator({
      ...common,
      capability: "DOCUMENT_DRAFT",
      humanInput: {
        templateContent: inputText,
        allowedVariables: "patient.fullName,currentDate,clinic.name,professional.fullName",
        documentCategory: "OTHER",
        tone: "claro y profesional",
        draftGoal: inputText || "mejorar claridad"
      }
    });
  } else {
    await runAIOrchestrator(common);
  }

  revalidatePath(pathname);
  if (patientId) {
    revalidatePath(`/patients/${patientId}/clinical`);
    revalidatePath(`/patients/${patientId}/treatments`);
    revalidatePath(`/patients/${patientId}/documents`);
  }
  revalidatePath("/dashboard");
}
