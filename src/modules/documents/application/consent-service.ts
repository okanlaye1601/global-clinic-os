import { AuditAction, PermissionAction, PermissionScope, Prisma } from "@prisma/client";
import { prisma } from "@/shared/db/prisma";
import { AccessDeniedError, NotFoundError } from "@/shared/errors/app-error";
import { requirePermission } from "@/shared/rbac/permissions";
import type { TenantContext } from "@/shared/tenant/tenant-context";
import { buildTemplateVariables, documentInclude, renderGeneratedContent } from "@/modules/documents/application/document-service";
import { getDocumentTemplate } from "@/modules/documents/application/template-service";
import { assertConsentCanChange, consentDecisionSchema, consentSchema, type ConsentDecisionInput, type ConsentInput } from "@/modules/documents/domain/document";

const consentInclude = {
  patient: true,
  clinicalDocument: { include: documentInclude },
  acceptedVersion: true,
  template: true,
  treatmentPlan: true,
  treatmentProcedure: true,
  professional: true,
  createdBy: true
};

export async function listPatientConsents(tenant: TenantContext, patientId: string) {
  await requirePermission(tenant, { module: "consents", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  await assertPatientInTenant(tenant, patientId);
  return prisma.informedConsent.findMany({
    where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, patientId },
    include: consentInclude,
    orderBy: { updatedAt: "desc" }
  });
}

export async function getInformedConsent(tenant: TenantContext, consentId: string) {
  await requirePermission(tenant, { module: "consents", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  const consent = await prisma.informedConsent.findFirst({ where: { id: consentId, organizationId: tenant.organizationId, clinicId: tenant.clinicId }, include: consentInclude });
  if (!consent) throw new NotFoundError("Consentimiento no encontrado");
  return consent;
}

export async function createInformedConsent(tenant: TenantContext, actorUserId: string, requestId: string, input: ConsentInput) {
  await requirePermission(tenant, { module: "consents", action: PermissionAction.CREATE, scope: PermissionScope.CLINIC });
  const data = consentSchema.parse(input);
  const [patient, template, professional, treatmentPlan, treatmentProcedure] = await Promise.all([
    prisma.patient.findFirst({ where: { id: data.patientId, organizationId: tenant.organizationId, clinicId: tenant.clinicId }, include: { clinic: true } }),
    getDocumentTemplate(tenant, data.templateId),
    data.professionalId ? prisma.user.findFirst({ where: { id: data.professionalId, memberships: { some: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, status: "ACTIVE" } } } }) : Promise.resolve(null),
    data.treatmentPlanId ? prisma.treatmentPlan.findFirst({ where: { id: data.treatmentPlanId, organizationId: tenant.organizationId, clinicId: tenant.clinicId, patientId: data.patientId } }) : Promise.resolve(null),
    data.treatmentProcedureId ? prisma.treatmentProcedure.findFirst({ where: { id: data.treatmentProcedureId, organizationId: tenant.organizationId, clinicId: tenant.clinicId, treatmentPlan: { patientId: data.patientId } } }) : Promise.resolve(null)
  ]);
  if (!patient) throw new NotFoundError("Paciente no encontrado");
  if (data.professionalId && !professional) throw new AccessDeniedError("Profesional fuera del tenant activo");
  if (data.treatmentPlanId && !treatmentPlan) throw new AccessDeniedError("Plan fuera del paciente o tenant");
  if (data.treatmentProcedureId && !treatmentProcedure) throw new AccessDeniedError("Procedimiento fuera del paciente o tenant");

  const content = renderGeneratedContent(template.content, buildTemplateVariables({ patient, clinic: patient.clinic, professional, treatmentPlan }));
  return prisma.$transaction(async (tx) => {
    const document = await tx.clinicalDocument.create({
      data: {
        organizationId: tenant.organizationId,
        clinicId: tenant.clinicId,
        patientId: patient.id,
        category: "INFORMED_CONSENT",
        title: template.name,
        description: template.description,
        visibility: "PATIENT_VISIBLE",
        sourceType: "GENERATED",
        relatedTreatmentPlanId: data.treatmentPlanId || null,
        createdById: actorUserId
      }
    });
    const version = await tx.documentVersion.create({
      data: { organizationId: tenant.organizationId, clinicalDocumentId: document.id, versionNumber: 1, content, generatedData: { templateId: template.id }, createdById: actorUserId }
    });
    await tx.clinicalDocument.update({ where: { id: document.id }, data: { currentVersionId: version.id } });
    const consent = await tx.informedConsent.create({
      data: {
        organizationId: tenant.organizationId,
        clinicId: tenant.clinicId,
        patientId: patient.id,
        clinicalDocumentId: document.id,
        templateId: template.id,
        treatmentPlanId: data.treatmentPlanId || null,
        treatmentProcedureId: data.treatmentProcedureId || null,
        status: "PENDING",
        witnessName: data.witnessName || null,
        professionalId: data.professionalId || null,
        notes: data.notes || null,
        createdById: actorUserId
      },
      include: consentInclude
    });
    await tx.auditEvent.create({ data: auditData("CONSENT_CREATED", tenant, actorUserId, requestId, { patientId: patient.id, documentId: document.id, consentId: consent.id, versionId: version.id }) });
    return consent;
  });
}

export async function acceptInformedConsent(tenant: TenantContext, actorUserId: string, requestId: string, consentId: string, input: ConsentDecisionInput) {
  return decideConsent(tenant, actorUserId, requestId, consentId, "ACCEPTED", "CONSENT_ACCEPTED", input);
}

export async function declineInformedConsent(tenant: TenantContext, actorUserId: string, requestId: string, consentId: string, input: ConsentDecisionInput) {
  return decideConsent(tenant, actorUserId, requestId, consentId, "DECLINED", "CONSENT_DECLINED", input);
}

export async function revokeInformedConsent(tenant: TenantContext, actorUserId: string, requestId: string, consentId: string, input: ConsentDecisionInput) {
  await requirePermission(tenant, { module: "consents", action: PermissionAction.UPDATE, scope: PermissionScope.CLINIC });
  const current = await getInformedConsent(tenant, consentId);
  if (current.status !== "ACCEPTED") throw new AccessDeniedError("Solo se puede revocar un consentimiento aceptado");
  const data = consentDecisionSchema.parse(input);
  const consent = await prisma.informedConsent.update({ where: { id: current.id }, data: { status: "REVOKED", revokedAt: new Date(), notes: data.notes || current.notes }, include: consentInclude });
  await prisma.auditEvent.create({ data: auditData("CONSENT_REVOKED", tenant, actorUserId, requestId, { patientId: current.patientId, consentId: current.id, documentId: current.clinicalDocumentId }) });
  return consent;
}

async function decideConsent(tenant: TenantContext, actorUserId: string, requestId: string, consentId: string, status: "ACCEPTED" | "DECLINED", action: Extract<AuditAction, "CONSENT_ACCEPTED" | "CONSENT_DECLINED">, input: ConsentDecisionInput) {
  await requirePermission(tenant, { module: "consents", action: PermissionAction.UPDATE, scope: PermissionScope.CLINIC });
  const current = await getInformedConsent(tenant, consentId);
  assertConsentCanChange(current.status);
  if (!current.clinicalDocument.currentVersionId) throw new AccessDeniedError("El consentimiento no tiene version vigente");
  const data = consentDecisionSchema.parse(input);
  const consent = await prisma.informedConsent.update({
    where: { id: current.id },
    data: {
      status,
      acceptedAt: status === "ACCEPTED" ? new Date() : current.acceptedAt,
      declinedAt: status === "DECLINED" ? new Date() : current.declinedAt,
      acceptedVersionId: status === "ACCEPTED" ? current.clinicalDocument.currentVersionId : current.acceptedVersionId,
      acceptedByPatientName: data.acceptedByPatientName || null,
      patientDocumentNumber: data.patientDocumentNumber || null,
      witnessName: data.witnessName || current.witnessName,
      notes: data.notes || current.notes
    },
    include: consentInclude
  });
  await prisma.auditEvent.create({ data: auditData(action, tenant, actorUserId, requestId, { patientId: current.patientId, consentId: current.id, documentId: current.clinicalDocumentId, acceptedVersionId: consent.acceptedVersionId ?? "" }) });
  return consent;
}

async function assertPatientInTenant(tenant: TenantContext, patientId: string) {
  const patient = await prisma.patient.findFirst({ where: { id: patientId, organizationId: tenant.organizationId, clinicId: tenant.clinicId } });
  if (!patient) throw new NotFoundError("Paciente no encontrado en el tenant activo");
}

function auditData(action: AuditAction, tenant: TenantContext, actorUserId: string, requestId: string, metadata: Prisma.InputJsonObject): Prisma.AuditEventCreateInput {
  return { action, actorUser: { connect: { id: actorUserId } }, organization: { connect: { id: tenant.organizationId } }, clinic: { connect: { id: tenant.clinicId } }, requestId, module: "documents", metadata };
}
