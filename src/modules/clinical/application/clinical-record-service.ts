import { AuditAction, PermissionAction, PermissionScope, Prisma } from "@prisma/client";
import { prisma } from "@/shared/db/prisma";
import { AccessDeniedError, NotFoundError } from "@/shared/errors/app-error";
import { appendAuditEvent } from "@/modules/audit/application/audit-service";
import {
  assertPatientScope,
  clinicalAttachmentInputSchema,
  clinicalEvolutionNoteInputSchema,
  clinicalRecordInputSchema,
  clinicalRecordSnapshot,
  type ClinicalAttachmentInput,
  type ClinicalEvolutionNoteInput,
  type ClinicalRecordInput
} from "@/modules/clinical/domain/clinical-record";
import { canAccess, requirePermission } from "@/shared/rbac/permissions";
import type { PatientPortalSession } from "@/shared/auth/patient-session";
import type { TenantContext } from "@/shared/tenant/tenant-context";

export async function getClinicalRecordView(tenant: TenantContext, patientId: string) {
  await requirePermission(tenant, { module: "clinical", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  const patient = await prisma.patient.findFirst({
    where: { id: patientId, organizationId: tenant.organizationId, clinicId: tenant.clinicId },
    include: {
      clinicalRecord: {
        include: {
          attachments: { orderBy: { createdAt: "desc" } },
          notes: { include: { authorUser: true }, orderBy: { createdAt: "desc" } },
          versions: { include: { changedByUser: true }, orderBy: { versionNumber: "desc" } }
        }
      }
    }
  });

  if (!patient) throw new NotFoundError("Paciente no encontrado en el tenant activo");
  return { patient, clinicalRecord: patient.clinicalRecord };
}

export async function getClinicalRecordForPortal(session: PatientPortalSession) {
  assertPatientScope(session.patientId, session.patientId);
  const record = await prisma.clinicalRecord.findFirst({
    where: {
      organizationId: session.organizationId,
      clinicId: session.clinicId,
      patientId: session.patientId
    },
    select: {
      summary: true,
      allergies: true,
      currentMedication: true,
      generalObservations: true,
      updatedAt: true
    }
  });

  return record;
}

export async function canEditClinicalRecord(tenant: TenantContext) {
  const [canUpdate, canCreate] = await Promise.all([
    canAccess(tenant.roleCode, { module: "clinical", action: PermissionAction.UPDATE, scope: PermissionScope.CLINIC }),
    canAccess(tenant.roleCode, { module: "clinical", action: PermissionAction.CREATE, scope: PermissionScope.CLINIC })
  ]);
  return canUpdate || canCreate;
}

export async function saveClinicalRecord(
  tenant: TenantContext,
  actorUserId: string,
  requestId: string,
  patientId: string,
  input: ClinicalRecordInput
) {
  const data = clinicalRecordInputSchema.parse(input);
  const patient = await prisma.patient.findFirst({
    where: { id: patientId, organizationId: tenant.organizationId, clinicId: tenant.clinicId }
  });
  if (!patient) throw new NotFoundError("Paciente no encontrado en el tenant activo");

  const current = await prisma.clinicalRecord.findFirst({
    where: { patientId, organizationId: tenant.organizationId, clinicId: tenant.clinicId },
    include: { versions: { orderBy: { versionNumber: "desc" }, take: 1 } }
  });

  await requireClinicalPermission(tenant, actorUserId, requestId, {
    module: "clinical",
    action: current ? PermissionAction.UPDATE : PermissionAction.CREATE,
    scope: PermissionScope.CLINIC
  });

  const snapshot = clinicalRecordSnapshot(data);
  const versionNumber = (current?.versions[0]?.versionNumber ?? 0) + 1;

  const record = await prisma.$transaction(async (tx) => {
    const saved = current
      ? await tx.clinicalRecord.update({
          where: { id: current.id },
          data: snapshot
        })
      : await tx.clinicalRecord.create({
          data: {
            organizationId: tenant.organizationId,
            clinicId: tenant.clinicId,
            patientId,
            ...snapshot
          }
        });

    await tx.clinicalRecordVersion.create({
      data: {
        clinicalRecordId: saved.id,
        organizationId: tenant.organizationId,
        clinicId: tenant.clinicId,
        patientId,
        versionNumber,
        changedByUserId: actorUserId,
        changeReason: data.changeReason || null,
        snapshot: snapshot as Prisma.InputJsonObject
      }
    });

    return saved;
  });

  await auditClinical(current ? "CLINICAL_RECORD_UPDATED" : "CLINICAL_RECORD_CREATED", tenant, actorUserId, requestId, patientId, {
    clinicalRecordId: record.id,
    versionNumber
  });

  return record;
}

export async function addClinicalEvolutionNote(
  tenant: TenantContext,
  actorUserId: string,
  requestId: string,
  patientId: string,
  input: ClinicalEvolutionNoteInput
) {
  await requireClinicalPermission(tenant, actorUserId, requestId, { module: "clinical", action: PermissionAction.CREATE, scope: PermissionScope.CLINIC });
  const data = clinicalEvolutionNoteInputSchema.parse(input);
  const record = await ensureClinicalRecordExists(tenant, patientId);

  const note = await prisma.clinicalEvolutionNote.create({
    data: {
      clinicalRecordId: record.id,
      organizationId: tenant.organizationId,
      clinicId: tenant.clinicId,
      patientId,
      authorUserId: actorUserId,
      note: data.note
    }
  });

  await auditClinical("CLINICAL_NOTE_CREATED", tenant, actorUserId, requestId, patientId, {
    clinicalRecordId: record.id,
    noteId: note.id
  });
  return note;
}

export async function addClinicalEvolutionNoteFromAI(
  tenant: TenantContext,
  actorUserId: string,
  requestId: string,
  patientId: string,
  input: ClinicalEvolutionNoteInput,
  aiSuggestionId: string
) {
  await requireClinicalPermission(tenant, actorUserId, requestId, { module: "clinical", action: PermissionAction.CREATE, scope: PermissionScope.CLINIC });
  const data = clinicalEvolutionNoteInputSchema.parse(input);
  const record = await ensureClinicalRecordExists(tenant, patientId);

  const note = await prisma.clinicalEvolutionNote.create({
    data: {
      clinicalRecordId: record.id,
      organizationId: tenant.organizationId,
      clinicId: tenant.clinicId,
      patientId,
      authorUserId: actorUserId,
      note: data.note,
      authorship: "AI_ASSISTED",
      aiSuggestionId
    }
  });

  await auditClinical("CLINICAL_NOTE_CREATED", tenant, actorUserId, requestId, patientId, {
    clinicalRecordId: record.id,
    noteId: note.id,
    authorship: "AI_ASSISTED",
    aiSuggestionId
  });
  return note;
}

export async function addClinicalAttachment(
  tenant: TenantContext,
  actorUserId: string,
  requestId: string,
  patientId: string,
  input: ClinicalAttachmentInput
) {
  await requireClinicalPermission(tenant, actorUserId, requestId, { module: "clinical", action: PermissionAction.CREATE, scope: PermissionScope.CLINIC });
  const data = clinicalAttachmentInputSchema.parse(input);
  const record = await ensureClinicalRecordExists(tenant, patientId);

  const attachment = await prisma.clinicalAttachment.create({
    data: {
      clinicalRecordId: record.id,
      organizationId: tenant.organizationId,
      clinicId: tenant.clinicId,
      patientId,
      uploadedByUserId: actorUserId,
      type: data.type,
      fileName: data.fileName,
      storageKey: data.storageKey,
      mimeType: data.mimeType,
      sizeBytes: data.sizeBytes,
      description: data.description || null
    }
  });

  await auditClinical("CLINICAL_ATTACHMENT_ADDED", tenant, actorUserId, requestId, patientId, {
    clinicalRecordId: record.id,
    attachmentId: attachment.id,
    type: attachment.type
  });
  return attachment;
}

async function ensureClinicalRecordExists(tenant: TenantContext, patientId: string) {
  const patient = await prisma.patient.findFirst({
    where: { id: patientId, organizationId: tenant.organizationId, clinicId: tenant.clinicId }
  });
  if (!patient) throw new NotFoundError("Paciente no encontrado en el tenant activo");

  const record = await prisma.clinicalRecord.findFirst({
    where: { patientId, organizationId: tenant.organizationId, clinicId: tenant.clinicId }
  });
  if (record) return record;

  return prisma.clinicalRecord.create({
    data: {
      organizationId: tenant.organizationId,
      clinicId: tenant.clinicId,
      patientId
    }
  });
}

async function auditClinical(
  action: Extract<AuditAction, "CLINICAL_RECORD_CREATED" | "CLINICAL_RECORD_UPDATED" | "CLINICAL_NOTE_CREATED" | "CLINICAL_ATTACHMENT_ADDED">,
  tenant: TenantContext,
  actorUserId: string,
  requestId: string,
  patientId: string,
  metadata: Prisma.InputJsonObject
) {
  await appendAuditEvent({
    action,
    actorUserId,
    organizationId: tenant.organizationId,
    clinicId: tenant.clinicId,
    requestId,
    module: "clinical",
    metadata: { patientId, ...metadata }
  });
}

async function requireClinicalPermission(
  tenant: TenantContext,
  actorUserId: string,
  requestId: string,
  check: { module: "clinical"; action: PermissionAction; scope: PermissionScope }
) {
  try {
    await requirePermission(tenant, check);
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      await appendAuditEvent({
        action: "ACCESS_DENIED",
        actorUserId,
        organizationId: tenant.organizationId,
        clinicId: tenant.clinicId,
        requestId,
        module: "clinical",
        metadata: { reason: error.message, requiredAction: check.action, scope: check.scope }
      });
    }
    throw error;
  }
}
