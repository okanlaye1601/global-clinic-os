import { PermissionAction, PermissionScope, Prisma } from "@prisma/client";
import { prisma } from "@/shared/db/prisma";
import { NotFoundError } from "@/shared/errors/app-error";
import { requirePermission } from "@/shared/rbac/permissions";
import { assertSameTenant, type TenantContext } from "@/shared/tenant/tenant-context";
import { appendAuditEvent } from "@/modules/audit/application/audit-service";
import { normalizePatientInput, patientInputSchema, type PatientInput } from "@/modules/patients/domain/patient";

export async function listPatients(tenant: TenantContext, query?: string) {
  await requirePermission(tenant, { module: "patients", action: PermissionAction.READ, scope: PermissionScope.CLINIC });

  const search = query?.trim();
  const where: Prisma.PatientWhereInput = {
    organizationId: tenant.organizationId,
    clinicId: tenant.clinicId,
    ...(search
      ? {
          OR: [
            { firstName: { contains: search, mode: "insensitive" } },
            { lastName: { contains: search, mode: "insensitive" } },
            { documentNumber: { contains: search, mode: "insensitive" } },
            { phone: { contains: search, mode: "insensitive" } }
          ]
        }
      : {})
  };

  return prisma.patient.findMany({
    where,
    orderBy: [{ status: "asc" }, { lastName: "asc" }, { firstName: "asc" }],
    take: 100
  });
}

export async function getPatientById(tenant: TenantContext, patientId: string) {
  await requirePermission(tenant, { module: "patients", action: PermissionAction.READ, scope: PermissionScope.CLINIC });

  const patient = await prisma.patient.findFirst({
    where: {
      id: patientId,
      organizationId: tenant.organizationId,
      clinicId: tenant.clinicId
    }
  });

  if (!patient) throw new NotFoundError("Paciente no encontrado en el tenant activo");
  assertSameTenant(patient.clinicId, tenant);
  return patient;
}

export async function createPatient(
  tenant: TenantContext,
  actorUserId: string,
  requestId: string,
  input: PatientInput
) {
  await requirePermission(tenant, { module: "patients", action: PermissionAction.CREATE, scope: PermissionScope.CLINIC });
  const data = normalizePatientInput(patientInputSchema.parse(input));

  const patient = await prisma.patient.create({
    data: {
      organizationId: tenant.organizationId,
      clinicId: tenant.clinicId,
      firstName: data.firstName,
      lastName: data.lastName,
      documentType: data.documentType,
      documentNumber: data.documentNumber,
      phone: data.phone,
      email: data.email,
      status: data.status
    }
  });

  await appendAuditEvent({
    action: "PATIENT_CREATED",
    actorUserId,
    organizationId: tenant.organizationId,
    clinicId: tenant.clinicId,
    requestId,
    module: "patients",
    metadata: { patientId: patient.id, documentType: patient.documentType }
  });

  return patient;
}

export async function updatePatient(
  tenant: TenantContext,
  actorUserId: string,
  requestId: string,
  patientId: string,
  input: PatientInput
) {
  await requirePermission(tenant, { module: "patients", action: PermissionAction.UPDATE, scope: PermissionScope.CLINIC });
  await getPatientById(tenant, patientId);
  const data = normalizePatientInput(patientInputSchema.parse(input));

  const patient = await prisma.patient.update({
    where: { id: patientId },
    data: {
      firstName: data.firstName,
      lastName: data.lastName,
      documentType: data.documentType,
      documentNumber: data.documentNumber,
      phone: data.phone,
      email: data.email,
      status: data.status
    }
  });

  await appendAuditEvent({
    action: "PATIENT_UPDATED",
    actorUserId,
    organizationId: tenant.organizationId,
    clinicId: tenant.clinicId,
    requestId,
    module: "patients",
    metadata: { patientId: patient.id, status: patient.status }
  });

  return patient;
}

export async function deactivatePatient(
  tenant: TenantContext,
  actorUserId: string,
  requestId: string,
  patientId: string
) {
  await requirePermission(tenant, { module: "patients", action: PermissionAction.DELETE, scope: PermissionScope.CLINIC });
  await getPatientById(tenant, patientId);

  const patient = await prisma.patient.update({
    where: { id: patientId },
    data: { status: "INACTIVE" }
  });

  await appendAuditEvent({
    action: "PATIENT_DELETED",
    actorUserId,
    organizationId: tenant.organizationId,
    clinicId: tenant.clinicId,
    requestId,
    module: "patients",
    metadata: { patientId: patient.id, softDelete: true }
  });

  return patient;
}
