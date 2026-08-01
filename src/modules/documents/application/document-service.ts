import { AuditAction, ClinicalDocumentVisibility, PermissionAction, PermissionScope, Prisma } from "@prisma/client";
import { prisma } from "@/shared/db/prisma";
import { AccessDeniedError, NotFoundError } from "@/shared/errors/app-error";
import { requirePermission } from "@/shared/rbac/permissions";
import type { PatientPortalSession } from "@/shared/auth/patient-session";
import type { TenantContext } from "@/shared/tenant/tenant-context";
import { documentStorage } from "@/modules/documents/application/storage-provider";
import {
  assertDocumentEditable,
  documentMetaSchema,
  documentVersionSchema,
  generatedDocumentSchema,
  renderTemplate,
  type DocumentMetaInput,
  type DocumentVersionInput,
  type GeneratedDocumentInput
} from "@/modules/documents/domain/document";

export const documentInclude = {
  patient: true,
  clinic: true,
  createdBy: true,
  currentVersion: { include: { createdBy: true } },
  versions: { include: { createdBy: true }, orderBy: { versionNumber: "desc" as const } },
  informedConsent: { include: { professional: true, acceptedVersion: true } },
  relatedTreatmentPlan: true,
  relatedBudget: true,
  relatedPayment: true
};

export async function listPatientDocuments(tenant: TenantContext, patientId: string) {
  await requirePermission(tenant, { module: "documents", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  await assertPatientInTenant(tenant, patientId);
  return prisma.clinicalDocument.findMany({
    where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, patientId },
    include: documentInclude,
    orderBy: { updatedAt: "desc" }
  });
}

export async function listPortalDocuments(session: PatientPortalSession) {
  return prisma.clinicalDocument.findMany({
    where: { organizationId: session.organizationId, clinicId: session.clinicId, patientId: session.patientId, visibility: "PATIENT_VISIBLE", status: { in: ["ACTIVE", "ARCHIVED"] } },
    include: documentInclude,
    orderBy: { updatedAt: "desc" }
  });
}

export async function getDocument(tenant: TenantContext, documentId: string) {
  await requirePermission(tenant, { module: "documents", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  const document = await prisma.clinicalDocument.findFirst({
    where: { id: documentId, organizationId: tenant.organizationId, clinicId: tenant.clinicId },
    include: documentInclude
  });
  if (!document) throw new NotFoundError("Documento no encontrado");
  return document;
}

export async function getPortalDocument(session: PatientPortalSession, documentId: string) {
  const document = await prisma.clinicalDocument.findFirst({
    where: { id: documentId, organizationId: session.organizationId, clinicId: session.clinicId, patientId: session.patientId, visibility: "PATIENT_VISIBLE", status: { in: ["ACTIVE", "ARCHIVED"] } },
    include: documentInclude
  });
  if (!document) throw new NotFoundError("Documento no disponible");
  return document;
}

export async function createUploadedDocument(tenant: TenantContext, actorUserId: string, requestId: string, input: DocumentMetaInput, file: File) {
  await requirePermission(tenant, { module: "documents", action: PermissionAction.CREATE, scope: PermissionScope.CLINIC });
  const data = documentMetaSchema.parse(input);
  await assertPatientInTenant(tenant, data.patientId);
  await assertRelationsInTenant(tenant, data.patientId, data);
  const stored = await documentStorage.save(file, { organizationId: tenant.organizationId, clinicId: tenant.clinicId, patientId: data.patientId });

  return prisma.$transaction(async (tx) => {
    const document = await tx.clinicalDocument.create({
      data: {
        organizationId: tenant.organizationId,
        clinicId: tenant.clinicId,
        patientId: data.patientId,
        category: data.category,
        title: data.title,
        description: data.description || null,
        visibility: data.visibility,
        sourceType: "UPLOADED",
        relatedTreatmentPlanId: data.relatedTreatmentPlanId || null,
        relatedBudgetId: data.relatedBudgetId || null,
        relatedPaymentId: data.relatedPaymentId || null,
        createdById: actorUserId
      }
    });
    const version = await tx.documentVersion.create({
      data: { organizationId: tenant.organizationId, clinicalDocumentId: document.id, versionNumber: 1, storageKey: stored.storageKey, fileName: stored.fileName, mimeType: stored.mimeType, fileSize: stored.fileSize, checksum: stored.checksum, createdById: actorUserId }
    });
    const updated = await tx.clinicalDocument.update({ where: { id: document.id }, data: { currentVersionId: version.id }, include: documentInclude });
    await tx.auditEvent.create({ data: auditData("DOCUMENT_UPLOADED", tenant, actorUserId, requestId, { patientId: data.patientId, documentId: document.id, versionId: version.id, category: data.category }) });
    return updated;
  });
}

export async function createGeneratedDocument(tenant: TenantContext, actorUserId: string, requestId: string, input: GeneratedDocumentInput) {
  await requirePermission(tenant, { module: "documents", action: PermissionAction.CREATE, scope: PermissionScope.CLINIC });
  const data = generatedDocumentSchema.parse(input);
  await assertPatientInTenant(tenant, data.patientId);
  await assertRelationsInTenant(tenant, data.patientId, data);
  return prisma.$transaction(async (tx) => {
    const document = await tx.clinicalDocument.create({
      data: {
        organizationId: tenant.organizationId,
        clinicId: tenant.clinicId,
        patientId: data.patientId,
        category: data.category,
        title: data.title,
        description: data.description || null,
        visibility: data.visibility,
        sourceType: "GENERATED",
        relatedTreatmentPlanId: data.relatedTreatmentPlanId || null,
        relatedBudgetId: data.relatedBudgetId || null,
        relatedPaymentId: data.relatedPaymentId || null,
        createdById: actorUserId
      }
    });
    const version = await tx.documentVersion.create({
      data: { organizationId: tenant.organizationId, clinicalDocumentId: document.id, versionNumber: 1, content: data.content, generatedData: { templateId: data.templateId }, createdById: actorUserId }
    });
    const updated = await tx.clinicalDocument.update({ where: { id: document.id }, data: { currentVersionId: version.id }, include: documentInclude });
    await tx.auditEvent.create({ data: auditData("DOCUMENT_GENERATED", tenant, actorUserId, requestId, { patientId: data.patientId, documentId: document.id, versionId: version.id, templateId: data.templateId }) });
    return updated;
  });
}

export async function createDocumentVersion(tenant: TenantContext, actorUserId: string, requestId: string, documentId: string, input: DocumentVersionInput, file?: File) {
  await requirePermission(tenant, { module: "documents", action: PermissionAction.UPDATE, scope: PermissionScope.CLINIC });
  const current = await getDocument(tenant, documentId);
  assertDocumentEditable(current.status);
  const data = documentVersionSchema.parse(input);
  const stored = file ? await documentStorage.save(file, { organizationId: tenant.organizationId, clinicId: tenant.clinicId, patientId: current.patientId }) : null;
  const nextVersion = (current.versions[0]?.versionNumber ?? 0) + 1;
  return prisma.$transaction(async (tx) => {
    const version = await tx.documentVersion.create({
      data: {
        organizationId: tenant.organizationId,
        clinicalDocumentId: current.id,
        versionNumber: nextVersion,
        storageKey: stored?.storageKey ?? null,
        fileName: stored?.fileName ?? null,
        mimeType: stored?.mimeType ?? null,
        fileSize: stored?.fileSize ?? null,
        checksum: stored?.checksum ?? null,
        content: stored ? null : data.content ?? current.currentVersion?.content ?? "",
        createdById: actorUserId
      }
    });
    const updated = await tx.clinicalDocument.update({
      where: { id: current.id },
      data: { currentVersionId: version.id, title: data.title ?? current.title, visibility: data.visibility ?? current.visibility },
      include: documentInclude
    });
    await tx.auditEvent.create({ data: auditData("DOCUMENT_VERSION_CREATED", tenant, actorUserId, requestId, { patientId: current.patientId, documentId: current.id, versionId: version.id }) });
    return updated;
  });
}

export async function changeDocumentVisibility(tenant: TenantContext, actorUserId: string, requestId: string, documentId: string, visibility: ClinicalDocumentVisibility) {
  await requirePermission(tenant, { module: "documents", action: PermissionAction.UPDATE, scope: PermissionScope.CLINIC });
  const current = await getDocument(tenant, documentId);
  const document = await prisma.clinicalDocument.update({ where: { id: current.id }, data: { visibility }, include: documentInclude });
  await prisma.auditEvent.create({ data: auditData("DOCUMENT_VISIBILITY_CHANGED", tenant, actorUserId, requestId, { patientId: current.patientId, documentId: current.id, visibility }) });
  return document;
}

export async function archiveDocument(tenant: TenantContext, actorUserId: string, requestId: string, documentId: string) {
  return setDocumentStatus(tenant, actorUserId, requestId, documentId, "ARCHIVED", "DOCUMENT_ARCHIVED");
}

export async function voidDocument(tenant: TenantContext, actorUserId: string, requestId: string, documentId: string) {
  return setDocumentStatus(tenant, actorUserId, requestId, documentId, "VOIDED", "DOCUMENT_VOIDED");
}

export async function downloadDocument(tenant: TenantContext, actorUserId: string, requestId: string, documentId: string) {
  const document = await getDocument(tenant, documentId);
  return readDocumentPayload(document, () => prisma.auditEvent.create({ data: auditData("DOCUMENT_DOWNLOADED", tenant, actorUserId, requestId, { patientId: document.patientId, documentId: document.id, versionId: document.currentVersionId ?? "" }) }));
}

export async function printDocument(tenant: TenantContext, actorUserId: string, requestId: string, documentId: string) {
  const document = await getDocument(tenant, documentId);
  await prisma.auditEvent.create({ data: auditData("DOCUMENT_PRINTED", tenant, actorUserId, requestId, { patientId: document.patientId, documentId: document.id, versionId: document.currentVersionId ?? "" }) });
  return document;
}

export async function downloadPortalDocument(session: PatientPortalSession, documentId: string) {
  const document = await getPortalDocument(session, documentId);
  return readDocumentPayload(document);
}

export function buildTemplateVariables(input: {
  patient: { firstName: string; lastName: string; documentNumber: string; phone: string; email: string | null; createdAt: Date };
  clinic: { name: string };
  professional?: { name: string } | null;
  treatmentPlan?: { name: string } | null;
  budget?: { budgetNumber: string; version: number } | null;
}) {
  return {
    "patient.fullName": `${input.patient.firstName} ${input.patient.lastName}`,
    "patient.documentNumber": input.patient.documentNumber,
    "patient.birthDate": "",
    "patient.age": "",
    "patient.phone": input.patient.phone,
    "patient.email": input.patient.email ?? "",
    "clinic.name": input.clinic.name,
    "clinic.address": "",
    "clinic.phone": "",
    "clinic.email": "",
    "professional.fullName": input.professional?.name ?? "",
    "professional.license": "",
    "appointment.date": "",
    "treatmentPlan.name": input.treatmentPlan?.name ?? "",
    "budget.number": input.budget ? `${input.budget.budgetNumber} V${input.budget.version}` : "",
    currentDate: new Date().toLocaleDateString("es-AR", { timeZone: "America/Buenos_Aires" })
  };
}

export function renderGeneratedContent(templateContent: string, variables: Record<string, string | undefined>) {
  return renderTemplate(templateContent, variables);
}

async function setDocumentStatus(tenant: TenantContext, actorUserId: string, requestId: string, documentId: string, status: "ARCHIVED" | "VOIDED", action: Extract<AuditAction, "DOCUMENT_ARCHIVED" | "DOCUMENT_VOIDED">) {
  await requirePermission(tenant, { module: "documents", action: PermissionAction.UPDATE, scope: PermissionScope.CLINIC });
  const current = await getDocument(tenant, documentId);
  const document = await prisma.clinicalDocument.update({ where: { id: current.id }, data: { status, archivedAt: status === "ARCHIVED" ? new Date() : current.archivedAt }, include: documentInclude });
  await prisma.auditEvent.create({ data: auditData(action, tenant, actorUserId, requestId, { patientId: current.patientId, documentId: current.id }) });
  return document;
}

async function readDocumentPayload(document: Awaited<ReturnType<typeof getDocument>> | Awaited<ReturnType<typeof getPortalDocument>>, audit?: () => Promise<unknown>) {
  const version = document.currentVersion;
  if (!version) throw new NotFoundError("El documento no tiene version vigente");
  await audit?.();
  if (version.storageKey) {
    const bytes = await documentStorage.read(version.storageKey);
    return { bytes, fileName: version.fileName ?? `${document.title}.bin`, mimeType: version.mimeType ?? "application/octet-stream" };
  }
  return { bytes: Buffer.from(version.content ?? "", "utf8"), fileName: `${document.title}.html`, mimeType: "text/html; charset=utf-8" };
}

async function assertPatientInTenant(tenant: TenantContext, patientId: string) {
  const patient = await prisma.patient.findFirst({ where: { id: patientId, organizationId: tenant.organizationId, clinicId: tenant.clinicId } });
  if (!patient) throw new NotFoundError("Paciente no encontrado en el tenant activo");
}

async function assertRelationsInTenant(tenant: TenantContext, patientId: string, input: { relatedTreatmentPlanId?: string; relatedBudgetId?: string; relatedPaymentId?: string }) {
  if (input.relatedTreatmentPlanId) {
    const plan = await prisma.treatmentPlan.findFirst({ where: { id: input.relatedTreatmentPlanId, organizationId: tenant.organizationId, clinicId: tenant.clinicId, patientId } });
    if (!plan) throw new AccessDeniedError("El plan relacionado pertenece a otro paciente o tenant");
  }
  if (input.relatedBudgetId) {
    const budget = await prisma.budget.findFirst({ where: { id: input.relatedBudgetId, organizationId: tenant.organizationId, clinicId: tenant.clinicId, patientId } });
    if (!budget) throw new AccessDeniedError("El presupuesto relacionado pertenece a otro paciente o tenant");
  }
  if (input.relatedPaymentId) {
    const payment = await prisma.payment.findFirst({ where: { id: input.relatedPaymentId, organizationId: tenant.organizationId, clinicId: tenant.clinicId, patientId } });
    if (!payment) throw new AccessDeniedError("El pago relacionado pertenece a otro paciente o tenant");
  }
}

function auditData(action: AuditAction, tenant: TenantContext, actorUserId: string, requestId: string, metadata: Prisma.InputJsonObject): Prisma.AuditEventCreateInput {
  return { action, actorUser: { connect: { id: actorUserId } }, organization: { connect: { id: tenant.organizationId } }, clinic: { connect: { id: tenant.clinicId } }, requestId, module: "documents", metadata };
}
