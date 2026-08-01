"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { loginPatientPortal, logoutPatientPortal } from "@/modules/patients/application/patient-portal-auth-service";
import { activatePatientPortal, deactivatePatientPortal, resetPatientPortalAccess } from "@/modules/patients/application/patient-portal-admin-service";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { resolveRequestId } from "@/shared/logging/request-id";

export async function patientPortalLoginAction(formData: FormData) {
  await loginPatientPortal(
    String(formData.get("email") ?? ""),
    String(formData.get("password") ?? ""),
    await resolveRequestId()
  );
  redirect("/portal");
}

export async function patientPortalLogoutAction() {
  await logoutPatientPortal(await resolveRequestId());
  redirect("/portal/login");
}

export async function activatePatientPortalAction(patientId: string) {
  const { session, tenant } = await requireAuthenticatedContext();
  await activatePatientPortal(tenant, session.userId, await resolveRequestId(), patientId);
  revalidatePath(`/patients/${patientId}`);
}

export async function resetPatientPortalAction(patientId: string) {
  const { session, tenant } = await requireAuthenticatedContext();
  await resetPatientPortalAccess(tenant, session.userId, await resolveRequestId(), patientId);
  revalidatePath(`/patients/${patientId}`);
}

export async function deactivatePatientPortalAction(patientId: string) {
  const { session, tenant } = await requireAuthenticatedContext();
  await deactivatePatientPortal(tenant, session.userId, await resolveRequestId(), patientId);
  revalidatePath(`/patients/${patientId}`);
}
