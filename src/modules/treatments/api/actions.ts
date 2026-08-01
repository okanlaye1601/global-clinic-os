"use server";

import { DentalSurface, TreatmentPlanStatus, TreatmentProcedureStatus } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import {
  addTreatmentProcedure,
  cancelTreatmentPlan,
  cancelTreatmentProcedure,
  changeTreatmentPlanStatus,
  changeTreatmentProcedureStatus,
  completeTreatmentProcedure,
  createTreatmentPlan,
  updateTreatmentPlan,
  updateTreatmentProcedure
} from "@/modules/treatments/application/treatment-service";
import { resolveRequestId } from "@/shared/logging/request-id";

function planInput(formData: FormData) {
  return {
    name: String(formData.get("name") ?? ""),
    description: String(formData.get("description") ?? ""),
    diagnosis: String(formData.get("diagnosis") ?? ""),
    professionalId: String(formData.get("professionalId") ?? ""),
    notes: String(formData.get("notes") ?? "")
  };
}

function procedureInput(formData: FormData) {
  const toothNumberRaw = String(formData.get("toothNumber") ?? "");
  return {
    name: String(formData.get("name") ?? ""),
    internalCode: String(formData.get("internalCode") ?? ""),
    description: String(formData.get("description") ?? ""),
    toothNumber: toothNumberRaw ? Number(toothNumberRaw) : undefined,
    surface: String(formData.get("surface") ?? "") as DentalSurface | "",
    quantity: Number(formData.get("quantity") ?? 1),
    unitPrice: Number(formData.get("unitPrice") ?? 0),
    discountType: String(formData.get("discountType") ?? "NONE") as "NONE" | "PERCENTAGE" | "FIXED",
    discountValue: Number(formData.get("discountValue") ?? 0),
    professionalId: String(formData.get("professionalId") ?? ""),
    estimatedDate: String(formData.get("estimatedDate") ?? ""),
    notes: String(formData.get("notes") ?? ""),
    odontogramFindingId: String(formData.get("odontogramFindingId") ?? "")
  };
}

export async function createTreatmentPlanAction(patientId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  const plan = await createTreatmentPlan(tenant, session.userId, await resolveRequestId(), patientId, planInput(formData));
  revalidatePath(`/patients/${patientId}/treatments`);
  redirect(`/patients/${patientId}/treatments/${plan.id}`);
}

export async function updateTreatmentPlanAction(patientId: string, planId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  await updateTreatmentPlan(tenant, session.userId, await resolveRequestId(), planId, planInput(formData));
  revalidatePath(`/patients/${patientId}/treatments/${planId}`);
  redirect(`/patients/${patientId}/treatments/${planId}`);
}

export async function changeTreatmentPlanStatusAction(patientId: string, planId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  await changeTreatmentPlanStatus(tenant, session.userId, await resolveRequestId(), planId, String(formData.get("status")) as TreatmentPlanStatus);
  revalidatePath(`/patients/${patientId}/treatments`);
  redirect(`/patients/${patientId}/treatments/${planId}`);
}

export async function addTreatmentProcedureAction(patientId: string, planId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  await addTreatmentProcedure(tenant, session.userId, await resolveRequestId(), planId, procedureInput(formData));
  revalidatePath(`/patients/${patientId}/treatments/${planId}`);
  redirect(`/patients/${patientId}/treatments/${planId}`);
}

export async function updateTreatmentProcedureAction(patientId: string, planId: string, procedureId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  await updateTreatmentProcedure(tenant, session.userId, await resolveRequestId(), procedureId, procedureInput(formData));
  revalidatePath(`/patients/${patientId}/treatments/${planId}`);
  redirect(`/patients/${patientId}/treatments/${planId}`);
}

export async function changeTreatmentProcedureStatusAction(patientId: string, planId: string, procedureId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  await changeTreatmentProcedureStatus(tenant, session.userId, await resolveRequestId(), procedureId, String(formData.get("status")) as TreatmentProcedureStatus);
  revalidatePath(`/patients/${patientId}/treatments/${planId}`);
  redirect(`/patients/${patientId}/treatments/${planId}`);
}

export async function cancelTreatmentPlanAction(patientId: string, planId: string) {
  const { session, tenant } = await requireAuthenticatedContext();
  await cancelTreatmentPlan(tenant, session.userId, await resolveRequestId(), planId);
  revalidatePath(`/patients/${patientId}/treatments`);
  redirect(`/patients/${patientId}/treatments/${planId}`);
}

export async function completeTreatmentProcedureAction(patientId: string, planId: string, procedureId: string) {
  const { session, tenant } = await requireAuthenticatedContext();
  await completeTreatmentProcedure(tenant, session.userId, await resolveRequestId(), procedureId);
  revalidatePath(`/patients/${patientId}/treatments/${planId}`);
  redirect(`/patients/${patientId}/treatments/${planId}`);
}

export async function cancelTreatmentProcedureAction(patientId: string, planId: string, procedureId: string) {
  const { session, tenant } = await requireAuthenticatedContext();
  await cancelTreatmentProcedure(tenant, session.userId, await resolveRequestId(), procedureId);
  revalidatePath(`/patients/${patientId}/treatments/${planId}`);
  redirect(`/patients/${patientId}/treatments/${planId}`);
}
