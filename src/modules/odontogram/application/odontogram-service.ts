import { AuditAction, PermissionAction, PermissionScope, Prisma } from "@prisma/client";
import { prisma } from "@/shared/db/prisma";
import { AccessDeniedError, NotFoundError } from "@/shared/errors/app-error";
import { appendAuditEvent } from "@/modules/audit/application/audit-service";
import { canAccess, requirePermission } from "@/shared/rbac/permissions";
import type { TenantContext } from "@/shared/tenant/tenant-context";
import { assertPatientTenant, odontogramEntryInputSchema, type OdontogramEntryInput } from "@/modules/odontogram/domain/odontogram";

export async function getOdontogramView(tenant: TenantContext, patientId: string) {
  await requirePermission(tenant, { module: "odontogram", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  const patient = await prisma.patient.findFirst({
    where: { id: patientId, organizationId: tenant.organizationId, clinicId: tenant.clinicId }
  });
  if (!patient) throw new NotFoundError("Paciente no encontrado en el tenant activo");

  const [entries, history, professionals] = await Promise.all([
    prisma.odontogramEntry.findMany({
      where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, patientId, voidedAt: null },
      include: { professional: true, _count: { select: { treatmentProcedures: true } } },
      orderBy: [{ toothNumber: "asc" }, { surface: "asc" }, { createdAt: "desc" }]
    }),
    prisma.odontogramEntryHistory.findMany({
      where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, patientId },
      include: { changedByUser: true },
      orderBy: { createdAt: "desc" },
      take: 100
    }),
    prisma.membership.findMany({
      where: {
        organizationId: tenant.organizationId,
        clinicId: tenant.clinicId,
        status: "ACTIVE",
        role: { code: "PROFESSIONAL" },
        user: { status: "ACTIVE" }
      },
      include: { user: true },
      orderBy: { user: { name: "asc" } }
    })
  ]);

  return { patient, entries, history, professionals: professionals.map((membership) => membership.user) };
}

export async function canManageOdontogram(tenant: TenantContext) {
  const [canCreate, canUpdate, canDelete] = await Promise.all([
    canAccess(tenant.roleCode, { module: "odontogram", action: PermissionAction.CREATE, scope: PermissionScope.CLINIC }),
    canAccess(tenant.roleCode, { module: "odontogram", action: PermissionAction.UPDATE, scope: PermissionScope.CLINIC }),
    canAccess(tenant.roleCode, { module: "odontogram", action: PermissionAction.DELETE, scope: PermissionScope.CLINIC })
  ]);
  return { canCreate, canUpdate, canDelete };
}

export async function createOdontogramEntry(
  tenant: TenantContext,
  actorUserId: string,
  requestId: string,
  patientId: string,
  input: OdontogramEntryInput
) {
  await requireOdontogramPermission(tenant, actorUserId, requestId, PermissionAction.CREATE);
  await assertPatientInTenant(tenant, patientId);
  const data = odontogramEntryInputSchema.parse(input);
  await assertProfessionalInTenant(tenant, data.professionalId);

  const entry = await prisma.odontogramEntry.create({
    data: {
      organizationId: tenant.organizationId,
      clinicId: tenant.clinicId,
      patientId,
      toothNumber: data.toothNumber,
      surface: data.surface,
      status: data.status,
      category: data.category,
      note: data.note ?? "",
      professionalId: data.professionalId
    }
  });

  await writeHistory(entry.id, tenant, actorUserId, patientId, "CREATED", odontogramSnapshot(entry));
  await auditOdontogram("ODONTOGRAM_ENTRY_CREATED", tenant, actorUserId, requestId, patientId, entry.id);
  return entry;
}

export async function updateOdontogramEntry(
  tenant: TenantContext,
  actorUserId: string,
  requestId: string,
  entryId: string,
  input: OdontogramEntryInput
) {
  await requireOdontogramPermission(tenant, actorUserId, requestId, PermissionAction.UPDATE);
  const current = await getEntryInTenant(tenant, entryId);
  const data = odontogramEntryInputSchema.parse(input);
  await assertProfessionalInTenant(tenant, data.professionalId);

  const entry = await prisma.odontogramEntry.update({
    where: { id: current.id },
    data: {
      toothNumber: data.toothNumber,
      surface: data.surface,
      status: data.status,
      category: data.category,
      note: data.note ?? "",
      professionalId: data.professionalId
    }
  });

  await writeHistory(entry.id, tenant, actorUserId, entry.patientId, "UPDATED", odontogramSnapshot(entry));
  await auditOdontogram("ODONTOGRAM_ENTRY_UPDATED", tenant, actorUserId, requestId, entry.patientId, entry.id);
  return entry;
}

export async function deleteOdontogramEntry(
  tenant: TenantContext,
  actorUserId: string,
  requestId: string,
  entryId: string
) {
  await requireOdontogramPermission(tenant, actorUserId, requestId, PermissionAction.DELETE);
  const current = await getEntryInTenant(tenant, entryId);
  const entry = await prisma.odontogramEntry.update({
    where: { id: current.id },
    data: { voidedAt: new Date() }
  });

  await writeHistory(entry.id, tenant, actorUserId, entry.patientId, "DELETED", odontogramSnapshot(entry));
  await auditOdontogram("ODONTOGRAM_ENTRY_DELETED", tenant, actorUserId, requestId, entry.patientId, entry.id);
  return entry;
}

async function assertPatientInTenant(tenant: TenantContext, patientId: string) {
  const patient = await prisma.patient.findFirst({
    where: { id: patientId, organizationId: tenant.organizationId, clinicId: tenant.clinicId }
  });
  if (!patient) throw new NotFoundError("Paciente no encontrado en el tenant activo");
  assertPatientTenant(patient, tenant);
  return patient;
}

async function assertProfessionalInTenant(tenant: TenantContext, professionalId: string) {
  const membership = await prisma.membership.findFirst({
    where: {
      userId: professionalId,
      organizationId: tenant.organizationId,
      clinicId: tenant.clinicId,
      status: "ACTIVE",
      role: { code: "PROFESSIONAL" },
      user: { status: "ACTIVE" }
    }
  });
  if (!membership) throw new AccessDeniedError("Profesional fuera del tenant activo");
}

async function getEntryInTenant(tenant: TenantContext, entryId: string) {
  const entry = await prisma.odontogramEntry.findFirst({
    where: { id: entryId, organizationId: tenant.organizationId, clinicId: tenant.clinicId, voidedAt: null }
  });
  if (!entry) throw new NotFoundError("Registro de odontograma no encontrado");
  return entry;
}

function odontogramSnapshot(entry: {
  toothNumber: number;
  surface: string;
  status: string;
  category: string;
  note: string;
  professionalId: string;
  voidedAt?: Date | null;
}) {
  return {
    toothNumber: entry.toothNumber,
    surface: entry.surface,
    status: entry.status,
    category: entry.category,
    note: entry.note,
    professionalId: entry.professionalId,
    voidedAt: entry.voidedAt?.toISOString() ?? null
  };
}

async function writeHistory(
  entryId: string,
  tenant: TenantContext,
  actorUserId: string,
  patientId: string,
  action: string,
  snapshot: Prisma.InputJsonObject
) {
  await prisma.odontogramEntryHistory.create({
    data: {
      odontogramEntryId: entryId,
      organizationId: tenant.organizationId,
      clinicId: tenant.clinicId,
      patientId,
      changedByUserId: actorUserId,
      action,
      snapshot
    }
  });
}

async function auditOdontogram(
  action: Extract<AuditAction, "ODONTOGRAM_ENTRY_CREATED" | "ODONTOGRAM_ENTRY_UPDATED" | "ODONTOGRAM_ENTRY_DELETED">,
  tenant: TenantContext,
  actorUserId: string,
  requestId: string,
  patientId: string,
  entryId: string
) {
  await appendAuditEvent({
    action,
    actorUserId,
    organizationId: tenant.organizationId,
    clinicId: tenant.clinicId,
    requestId,
    module: "odontogram",
    metadata: { patientId, entryId }
  });
}

async function requireOdontogramPermission(
  tenant: TenantContext,
  actorUserId: string,
  requestId: string,
  action: PermissionAction
) {
  try {
    await requirePermission(tenant, { module: "odontogram", action, scope: PermissionScope.CLINIC });
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      await appendAuditEvent({
        action: "ACCESS_DENIED",
        actorUserId,
        organizationId: tenant.organizationId,
        clinicId: tenant.clinicId,
        requestId,
        module: "odontogram",
        metadata: { reason: error.message, requiredAction: action }
      });
    }
    throw error;
  }
}
