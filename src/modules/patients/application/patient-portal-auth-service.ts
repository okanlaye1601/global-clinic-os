import { prisma } from "@/shared/db/prisma";
import { AuthenticationError, AccessDeniedError } from "@/shared/errors/app-error";
import { verifyPassword } from "@/modules/identity/domain/password";
import { appendAuditEvent } from "@/modules/audit/application/audit-service";
import { createPatientPortalSession, destroyCurrentPatientPortalSession, requirePatientPortalSession } from "@/shared/auth/patient-session";
import { patientPortalLoginSchema } from "@/modules/patients/domain/patient-portal";

export async function loginPatientPortal(email: string, password: string, requestId: string) {
  const credentials = patientPortalLoginSchema.parse({ email, password });
  const account = await prisma.patientPortalAccount.findUnique({
    where: { email: credentials.email.toLowerCase() },
    include: { patient: true }
  });

  if (!account || !(await verifyPassword(credentials.password, account.passwordHash))) {
    await appendAuditEvent({
      action: "LOGIN_FAILED",
      requestId,
      module: "patientPortal",
      metadata: { actorType: "patient", email: credentials.email.toLowerCase() }
    });
    throw new AuthenticationError("Credenciales invalidas");
  }

  if (account.status !== "ACTIVE" || account.patient.status !== "ACTIVE") {
    await appendAuditEvent({
      action: "ACCESS_DENIED",
      organizationId: account.organizationId,
      clinicId: account.clinicId,
      requestId,
      module: "patientPortal",
      metadata: { actorType: "patient", accountId: account.id, reason: "disabled" }
    });
    throw new AccessDeniedError("Portal de paciente desactivado");
  }

  await createPatientPortalSession(account.id, account.organizationId, account.clinicId, account.patientId);
  await appendAuditEvent({
    action: "LOGIN",
    organizationId: account.organizationId,
    clinicId: account.clinicId,
    requestId,
    module: "patientPortal",
    metadata: { actorType: "patient", accountId: account.id, patientId: account.patientId }
  });
}

export async function logoutPatientPortal(requestId: string) {
  const session = await requirePatientPortalSession();
  await destroyCurrentPatientPortalSession();
  await appendAuditEvent({
    action: "LOGOUT",
    organizationId: session.organizationId,
    clinicId: session.clinicId,
    requestId,
    module: "patientPortal",
    metadata: { actorType: "patient", accountId: session.accountId, patientId: session.patientId }
  });
}
