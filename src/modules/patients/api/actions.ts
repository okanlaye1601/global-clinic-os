"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { createPatient, deactivatePatient, updatePatient } from "@/modules/patients/application/patient-service";
import { resolveRequestId } from "@/shared/logging/request-id";

function patientInputFromForm(formData: FormData) {
  return {
    firstName: String(formData.get("firstName") ?? ""),
    lastName: String(formData.get("lastName") ?? ""),
    documentType: String(formData.get("documentType") ?? "DNI"),
    documentNumber: String(formData.get("documentNumber") ?? ""),
    phone: String(formData.get("phone") ?? ""),
    email: String(formData.get("email") ?? ""),
    status: String(formData.get("status") ?? "ACTIVE") as "ACTIVE" | "INACTIVE"
  };
}

function duplicateDocumentMessage(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"
    ? "Ya existe un paciente con ese documento en esta clinica."
    : null;
}

export async function createPatientAction(formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  try {
    const patient = await createPatient(tenant, session.userId, await resolveRequestId(), patientInputFromForm(formData));
    revalidatePath("/patients");
    redirect(`/patients/${patient.id}`);
  } catch (error) {
    const message = duplicateDocumentMessage(error);
    if (message) redirect(`/patients/new?error=${encodeURIComponent(message)}`);
    throw error;
  }
}

export async function updatePatientAction(patientId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  try {
    await updatePatient(tenant, session.userId, await resolveRequestId(), patientId, patientInputFromForm(formData));
    revalidatePath("/patients");
    revalidatePath(`/patients/${patientId}`);
    redirect(`/patients/${patientId}`);
  } catch (error) {
    const message = duplicateDocumentMessage(error);
    if (message) redirect(`/patients/${patientId}/edit?error=${encodeURIComponent(message)}`);
    throw error;
  }
}

export async function deactivatePatientAction(patientId: string) {
  const { session, tenant } = await requireAuthenticatedContext();
  await deactivatePatient(tenant, session.userId, await resolveRequestId(), patientId);
  revalidatePath("/patients");
  revalidatePath(`/patients/${patientId}`);
  redirect(`/patients/${patientId}`);
}
