"use server";

import { DentalFindingCategory, DentalFindingStatus, DentalSurface } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { createOdontogramEntry, deleteOdontogramEntry, updateOdontogramEntry } from "@/modules/odontogram/application/odontogram-service";
import { resolveRequestId } from "@/shared/logging/request-id";

function inputFromForm(formData: FormData) {
  return {
    toothNumber: Number(formData.get("toothNumber") ?? 0),
    surface: String(formData.get("surface") ?? "OCCLUSAL_INCISAL") as DentalSurface,
    status: String(formData.get("status") ?? "HEALTHY") as DentalFindingStatus,
    category: String(formData.get("category") ?? "EXISTING") as DentalFindingCategory,
    note: String(formData.get("note") ?? ""),
    professionalId: String(formData.get("professionalId") ?? "")
  };
}

export async function createOdontogramEntryAction(patientId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  await createOdontogramEntry(tenant, session.userId, await resolveRequestId(), patientId, inputFromForm(formData));
  revalidatePath(`/patients/${patientId}/odontogram`);
  redirect(`/patients/${patientId}/odontogram`);
}

export async function updateOdontogramEntryAction(patientId: string, entryId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  await updateOdontogramEntry(tenant, session.userId, await resolveRequestId(), entryId, inputFromForm(formData));
  revalidatePath(`/patients/${patientId}/odontogram`);
  redirect(`/patients/${patientId}/odontogram`);
}

export async function deleteOdontogramEntryAction(patientId: string, entryId: string) {
  const { session, tenant } = await requireAuthenticatedContext();
  await deleteOdontogramEntry(tenant, session.userId, await resolveRequestId(), entryId);
  revalidatePath(`/patients/${patientId}/odontogram`);
  redirect(`/patients/${patientId}/odontogram`);
}
