"use server";

import { ClinicalDocumentCategory, ClinicalDocumentVisibility } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { acceptInformedConsent, createInformedConsent, declineInformedConsent, revokeInformedConsent } from "@/modules/documents/application/consent-service";
import { archiveDocument, changeDocumentVisibility, createDocumentVersion, createGeneratedDocument, createUploadedDocument, printDocument, voidDocument } from "@/modules/documents/application/document-service";
import { createDocumentTemplate, deactivateDocumentTemplate, duplicateDocumentTemplate, updateDocumentTemplate } from "@/modules/documents/application/template-service";
import { resolveRequestId } from "@/shared/logging/request-id";

function documentMeta(patientId: string, formData: FormData) {
  return {
    patientId,
    title: String(formData.get("title") ?? ""),
    description: String(formData.get("description") ?? ""),
    category: String(formData.get("category") ?? "OTHER") as ClinicalDocumentCategory,
    visibility: String(formData.get("visibility") ?? "INTERNAL") as ClinicalDocumentVisibility,
    relatedTreatmentPlanId: String(formData.get("relatedTreatmentPlanId") ?? ""),
    relatedBudgetId: String(formData.get("relatedBudgetId") ?? ""),
    relatedPaymentId: String(formData.get("relatedPaymentId") ?? "")
  };
}

export async function uploadDocumentAction(patientId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  const file = formData.get("file");
  if (!(file instanceof File)) throw new Error("Selecciona un archivo valido");
  const document = await createUploadedDocument(tenant, session.userId, await resolveRequestId(), documentMeta(patientId, formData), file);
  revalidatePath(`/patients/${patientId}/documents`);
  redirect(`/patients/${patientId}/documents/${document.id}`);
}

export async function generateDocumentAction(patientId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  const document = await createGeneratedDocument(tenant, session.userId, await resolveRequestId(), {
    ...documentMeta(patientId, formData),
    templateId: String(formData.get("templateId") ?? ""),
    content: String(formData.get("content") ?? "")
  });
  revalidatePath(`/patients/${patientId}/documents`);
  redirect(`/patients/${patientId}/documents/${document.id}`);
}

export async function createDocumentVersionAction(patientId: string, documentId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  const file = formData.get("file");
  await createDocumentVersion(tenant, session.userId, await resolveRequestId(), documentId, {
    title: String(formData.get("title") ?? ""),
    content: String(formData.get("content") ?? ""),
    visibility: String(formData.get("visibility") || "INTERNAL") as ClinicalDocumentVisibility
  }, file instanceof File && file.size > 0 ? file : undefined);
  revalidatePath(`/patients/${patientId}/documents/${documentId}`);
  redirect(`/patients/${patientId}/documents/${documentId}`);
}

export async function changeDocumentVisibilityAction(patientId: string, documentId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  await changeDocumentVisibility(tenant, session.userId, await resolveRequestId(), documentId, String(formData.get("visibility")) as ClinicalDocumentVisibility);
  revalidatePath(`/patients/${patientId}/documents/${documentId}`);
  redirect(`/patients/${patientId}/documents/${documentId}`);
}

export async function archiveDocumentAction(patientId: string, documentId: string) {
  const { session, tenant } = await requireAuthenticatedContext();
  await archiveDocument(tenant, session.userId, await resolveRequestId(), documentId);
  revalidatePath(`/patients/${patientId}/documents`);
  redirect(`/patients/${patientId}/documents/${documentId}`);
}

export async function voidDocumentAction(patientId: string, documentId: string) {
  const { session, tenant } = await requireAuthenticatedContext();
  await voidDocument(tenant, session.userId, await resolveRequestId(), documentId);
  revalidatePath(`/patients/${patientId}/documents`);
  redirect(`/patients/${patientId}/documents/${documentId}`);
}

export async function printDocumentAction(patientId: string, documentId: string) {
  const { session, tenant } = await requireAuthenticatedContext();
  await printDocument(tenant, session.userId, await resolveRequestId(), documentId);
  redirect(`/patients/${patientId}/documents/${documentId}/print`);
}

export async function createConsentAction(patientId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  const consent = await createInformedConsent(tenant, session.userId, await resolveRequestId(), {
    patientId,
    templateId: String(formData.get("templateId") ?? ""),
    treatmentPlanId: String(formData.get("treatmentPlanId") ?? ""),
    treatmentProcedureId: String(formData.get("treatmentProcedureId") ?? ""),
    professionalId: String(formData.get("professionalId") ?? ""),
    witnessName: String(formData.get("witnessName") ?? ""),
    notes: String(formData.get("notes") ?? "")
  });
  revalidatePath(`/patients/${patientId}/documents`);
  redirect(`/patients/${patientId}/documents/${consent.clinicalDocumentId}`);
}

export async function acceptConsentAction(patientId: string, consentId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  const consent = await acceptInformedConsent(tenant, session.userId, await resolveRequestId(), consentId, decision(formData));
  revalidatePath(`/patients/${patientId}/documents`);
  redirect(`/patients/${patientId}/documents/${consent.clinicalDocumentId}`);
}

export async function declineConsentAction(patientId: string, consentId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  const consent = await declineInformedConsent(tenant, session.userId, await resolveRequestId(), consentId, decision(formData));
  revalidatePath(`/patients/${patientId}/documents`);
  redirect(`/patients/${patientId}/documents/${consent.clinicalDocumentId}`);
}

export async function revokeConsentAction(patientId: string, consentId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  const consent = await revokeInformedConsent(tenant, session.userId, await resolveRequestId(), consentId, decision(formData));
  revalidatePath(`/patients/${patientId}/documents`);
  redirect(`/patients/${patientId}/documents/${consent.clinicalDocumentId}`);
}

export async function createTemplateAction(formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  await createDocumentTemplate(tenant, session.userId, await resolveRequestId(), templateInput(formData));
  revalidatePath("/document-templates");
  redirect("/document-templates");
}

export async function updateTemplateAction(templateId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  await updateDocumentTemplate(tenant, session.userId, await resolveRequestId(), templateId, templateInput(formData));
  revalidatePath("/document-templates");
  redirect("/document-templates");
}

export async function duplicateTemplateAction(templateId: string) {
  const { session, tenant } = await requireAuthenticatedContext();
  await duplicateDocumentTemplate(tenant, session.userId, await resolveRequestId(), templateId);
  revalidatePath("/document-templates");
  redirect("/document-templates");
}

export async function deactivateTemplateAction(templateId: string) {
  const { session, tenant } = await requireAuthenticatedContext();
  await deactivateDocumentTemplate(tenant, session.userId, await resolveRequestId(), templateId);
  revalidatePath("/document-templates");
  redirect("/document-templates");
}

function decision(formData: FormData) {
  return {
    acceptedByPatientName: String(formData.get("acceptedByPatientName") ?? ""),
    patientDocumentNumber: String(formData.get("patientDocumentNumber") ?? ""),
    witnessName: String(formData.get("witnessName") ?? ""),
    notes: String(formData.get("notes") ?? "")
  };
}

function templateInput(formData: FormData) {
  return {
    name: String(formData.get("name") ?? ""),
    category: String(formData.get("category") ?? "OTHER") as ClinicalDocumentCategory,
    description: String(formData.get("description") ?? ""),
    content: String(formData.get("content") ?? ""),
    active: formData.get("active") === "on"
  };
}
