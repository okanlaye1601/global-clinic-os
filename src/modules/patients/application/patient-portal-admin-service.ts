import { PermissionAction, PermissionScope } from "@prisma/client";
import { prisma } from "@/shared/db/prisma";
import { appendAuditEvent } from "@/modules/audit/application/audit-service";
import { hashPassword } from "@/modules/identity/domain/password";
import { getPatientById } from "@/modules/patients/application/patient-service";
import { requirePermission } from "@/shared/rbac/permissions";
import type { TenantContext } from "@/shared/tenant/tenant-context";

const defaultPortalPassword = "Paciente12345!";

export async function activatePatientPortal(
  tenant: TenantContext,
  actorUserId: string,
  requestId: string,
  patientId: string
) {
  await requirePermission(tenant, { module: "patientPortal", action: PermissionAction.MANAGE, scope: PermissionScope.CLINIC });
  const patient = await getPatientById(tenant, patientId);
  const email = patient.email ?? `${patient.documentNumber}@patient.globalclinic.test`;

  const account = await prisma.patientPortalAccount.upsert({
    where: { patientId: patient.id },
    update: {
      passwordHash: await hashPassword(defaultPortalPassword),
      status: "ACTIVE"
    },
    create: {
      organizationId: tenant.organizationId,
      clinicId: tenant.clinicId,
      patientId: patient.id,
      email,
      passwordHash: await hashPassword(defaultPortalPassword)
    }
  });

  await appendAuditEvent({
    action: "PATIENT_PORTAL_ACTIVATED",
    actorUserId,
    organizationId: tenant.organizationId,
    clinicId: tenant.clinicId,
    requestId,
    module: "patientPortal",
    metadata: { patientId: patient.id, accountId: account.id }
  });

  return account;
}

export async function resetPatientPortalAccess(
  tenant: TenantContext,
  actorUserId: string,
  requestId: string,
  patientId: string
) {
  await requirePermission(tenant, { module: "patientPortal", action: PermissionAction.MANAGE, scope: PermissionScope.CLINIC });
  const patient = await getPatientById(tenant, patientId);
  const account = await prisma.patientPortalAccount.update({
    where: { patientId: patient.id },
    data: {
      passwordHash: await hashPassword(defaultPortalPassword),
      status: "ACTIVE"
    }
  });

  await appendAuditEvent({
    action: "PATIENT_PORTAL_RESET",
    actorUserId,
    organizationId: tenant.organizationId,
    clinicId: tenant.clinicId,
    requestId,
    module: "patientPortal",
    metadata: { patientId: patient.id, accountId: account.id }
  });

  return account;
}

export async function deactivatePatientPortal(
  tenant: TenantContext,
  actorUserId: string,
  requestId: string,
  patientId: string
) {
  await requirePermission(tenant, { module: "patientPortal", action: PermissionAction.MANAGE, scope: PermissionScope.CLINIC });
  const patient = await getPatientById(tenant, patientId);
  const account = await prisma.patientPortalAccount.update({
    where: { patientId: patient.id },
    data: { status: "DISABLED" }
  });

  await prisma.patientPortalSession.updateMany({
    where: { accountId: account.id, revokedAt: null },
    data: { revokedAt: new Date() }
  });

  await appendAuditEvent({
    action: "PATIENT_PORTAL_DEACTIVATED",
    actorUserId,
    organizationId: tenant.organizationId,
    clinicId: tenant.clinicId,
    requestId,
    module: "patientPortal",
    metadata: { patientId: patient.id, accountId: account.id }
  });

  return account;
}
