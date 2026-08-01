"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { ClinicalAttachmentType } from "@prisma/client";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { addClinicalAttachment, addClinicalEvolutionNote, saveClinicalRecord } from "@/modules/clinical/application/clinical-record-service";
import { resolveRequestId } from "@/shared/logging/request-id";

function recordInputFromForm(formData: FormData) {
  return {
    summary: String(formData.get("summary") ?? ""),
    consultationReason: String(formData.get("consultationReason") ?? ""),
    medicalHistory: String(formData.get("medicalHistory") ?? ""),
    allergies: String(formData.get("allergies") ?? ""),
    currentMedication: String(formData.get("currentMedication") ?? ""),
    systemicDiseases: String(formData.get("systemicDiseases") ?? ""),
    relevantHabits: String(formData.get("relevantHabits") ?? ""),
    generalObservations: String(formData.get("generalObservations") ?? ""),
    changeReason: String(formData.get("changeReason") ?? "")
  };
}

export async function saveClinicalRecordAction(patientId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  await saveClinicalRecord(tenant, session.userId, await resolveRequestId(), patientId, recordInputFromForm(formData));
  revalidatePath(`/patients/${patientId}/clinical`);
  revalidatePath(`/patients/${patientId}`);
  redirect(`/patients/${patientId}/clinical`);
}

export async function addClinicalEvolutionNoteAction(patientId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  await addClinicalEvolutionNote(tenant, session.userId, await resolveRequestId(), patientId, {
    note: String(formData.get("note") ?? "")
  });
  revalidatePath(`/patients/${patientId}/clinical`);
  redirect(`/patients/${patientId}/clinical`);
}

export async function addClinicalAttachmentAction(patientId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  await addClinicalAttachment(tenant, session.userId, await resolveRequestId(), patientId, {
    type: String(formData.get("type") ?? "DOCUMENT") as ClinicalAttachmentType,
    fileName: String(formData.get("fileName") ?? ""),
    storageKey: String(formData.get("storageKey") ?? ""),
    mimeType: String(formData.get("mimeType") ?? ""),
    sizeBytes: formData.get("sizeBytes") ? Number(formData.get("sizeBytes")) : undefined,
    description: String(formData.get("description") ?? "")
  });
  revalidatePath(`/patients/${patientId}/clinical`);
  redirect(`/patients/${patientId}/clinical`);
}
