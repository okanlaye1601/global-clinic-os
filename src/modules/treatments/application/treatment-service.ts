import { AuditAction, DentalSurface, PermissionAction, PermissionScope, Prisma, TreatmentPlanStatus, TreatmentProcedureStatus } from "@prisma/client";
import { prisma } from "@/shared/db/prisma";
import { AccessDeniedError, NotFoundError } from "@/shared/errors/app-error";
import { appendAuditEvent } from "@/modules/audit/application/audit-service";
import { requirePermission } from "@/shared/rbac/permissions";
import type { TenantContext } from "@/shared/tenant/tenant-context";
import {
  assertTreatmentPlanTransition,
  assertTreatmentProcedureTransition,
  calculateProcedureTotal,
  treatmentPlanInputSchema,
  treatmentProcedureInputSchema,
  type TreatmentPlanInput,
  type TreatmentProcedureInput
} from "@/modules/treatments/domain/treatment";

export async function listPatientTreatmentPlans(tenant: TenantContext, patientId: string) {
  await requirePermission(tenant, { module: "treatments", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  await assertPatientInTenant(tenant, patientId);
  return prisma.treatmentPlan.findMany({
    where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, patientId },
    include: { professional: true, _count: { select: { clinicalDocuments: true, informedConsents: true } }, procedures: { include: { professional: true, odontogramFinding: true, _count: { select: { informedConsents: true } } }, orderBy: { createdAt: "asc" } } },
    orderBy: { updatedAt: "desc" }
  });
}

export async function getTreatmentPlan(tenant: TenantContext, planId: string) {
  await requirePermission(tenant, { module: "treatments", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  const plan = await prisma.treatmentPlan.findFirst({
    where: { id: planId, organizationId: tenant.organizationId, clinicId: tenant.clinicId },
    include: { patient: true, professional: true, _count: { select: { clinicalDocuments: true, informedConsents: true } }, procedures: { include: { professional: true, odontogramFinding: true, _count: { select: { informedConsents: true } } }, orderBy: { createdAt: "asc" } } }
  });
  if (!plan) throw new NotFoundError("Plan de tratamiento no encontrado");
  return plan;
}

export async function createTreatmentPlan(tenant: TenantContext, actorUserId: string, requestId: string, patientId: string, input: TreatmentPlanInput) {
  await requirePermission(tenant, { module: "treatments", action: PermissionAction.CREATE, scope: PermissionScope.CLINIC });
  await assertPatientInTenant(tenant, patientId);
  const data = treatmentPlanInputSchema.parse(input);
  if (data.professionalId) await assertProfessionalInTenant(tenant, data.professionalId);

  const plan = await prisma.treatmentPlan.create({
    data: {
      organizationId: tenant.organizationId,
      clinicId: tenant.clinicId,
      patientId,
      name: data.name,
      description: data.description || null,
      diagnosis: data.diagnosis || null,
      professionalId: data.professionalId || null,
      notes: data.notes || null,
      createdById: actorUserId
    }
  });
  await auditTreatment("TREATMENT_PLAN_CREATED", tenant, actorUserId, requestId, patientId, { planId: plan.id });
  return plan;
}

export async function updateTreatmentPlan(tenant: TenantContext, actorUserId: string, requestId: string, planId: string, input: TreatmentPlanInput) {
  await requirePermission(tenant, { module: "treatments", action: PermissionAction.UPDATE, scope: PermissionScope.CLINIC });
  const current = await getTreatmentPlanRecord(tenant, planId);
  if (["CANCELLED", "COMPLETED"].includes(current.status)) throw new AccessDeniedError("Este plan no permite edicion clinica directa");
  const data = treatmentPlanInputSchema.parse(input);
  if (data.professionalId) await assertProfessionalInTenant(tenant, data.professionalId);
  const plan = await prisma.treatmentPlan.update({
    where: { id: current.id },
    data: {
      name: data.name,
      description: data.description || null,
      diagnosis: data.diagnosis || null,
      professionalId: data.professionalId || null,
      notes: data.notes || null,
      updatedById: actorUserId
    }
  });
  await auditTreatment("TREATMENT_PLAN_UPDATED", tenant, actorUserId, requestId, plan.patientId, { planId: plan.id });
  return plan;
}

export async function changeTreatmentPlanStatus(tenant: TenantContext, actorUserId: string, requestId: string, planId: string, status: TreatmentPlanStatus) {
  await requirePermission(tenant, { module: "treatments", action: PermissionAction.UPDATE, scope: PermissionScope.CLINIC });
  const current = await getTreatmentPlan(tenant, planId);
  assertTreatmentPlanTransition(current.status, status);
  if (status === "COMPLETED" && current.procedures.some((procedure) => !["COMPLETED", "CANCELLED"].includes(procedure.status))) {
    throw new AccessDeniedError("No puedes completar este plan porque todavia tiene procedimientos pendientes.");
  }
  const now = new Date();
  const plan = await prisma.treatmentPlan.update({
    where: { id: current.id },
    data: {
      status,
      updatedById: actorUserId,
      acceptedAt: status === "ACCEPTED" ? now : current.acceptedAt,
      startedAt: status === "IN_PROGRESS" ? now : current.startedAt,
      completedAt: status === "COMPLETED" ? now : current.completedAt,
      cancelledAt: status === "CANCELLED" ? now : current.cancelledAt
    }
  });
  await auditTreatment(status === "CANCELLED" ? "TREATMENT_PLAN_CANCELLED" : "TREATMENT_PLAN_STATUS_CHANGED", tenant, actorUserId, requestId, plan.patientId, { planId: plan.id, status });
  return plan;
}

export async function cancelTreatmentPlan(tenant: TenantContext, actorUserId: string, requestId: string, planId: string) {
  return changeTreatmentPlanStatus(tenant, actorUserId, requestId, planId, "CANCELLED");
}

export async function addTreatmentProcedure(tenant: TenantContext, actorUserId: string, requestId: string, planId: string, input: TreatmentProcedureInput) {
  await requirePermission(tenant, { module: "treatments", action: PermissionAction.CREATE, scope: PermissionScope.CLINIC });
  const plan = await getTreatmentPlanRecord(tenant, planId);
  if (["CANCELLED", "COMPLETED"].includes(plan.status)) throw new AccessDeniedError("Este plan no permite agregar procedimientos");
  const data = treatmentProcedureInputSchema.parse(input);
  if (data.professionalId) await assertProfessionalInTenant(tenant, data.professionalId);
  if (data.odontogramFindingId) await assertFindingInTenant(tenant, plan.patientId, data.odontogramFindingId);
  const total = calculateProcedureTotal(data.quantity, data.unitPrice, data.discountType, data.discountValue ?? 0);
  const procedure = await prisma.treatmentProcedure.create({
    data: {
      organizationId: tenant.organizationId,
      clinicId: tenant.clinicId,
      treatmentPlanId: plan.id,
      name: data.name,
      internalCode: data.internalCode || null,
      description: data.description || null,
      toothNumber: data.toothNumber ? Number(data.toothNumber) : null,
      surface: data.surface ? data.surface as DentalSurface : null,
      quantity: new Prisma.Decimal(data.quantity),
      unitPrice: new Prisma.Decimal(data.unitPrice),
      discountType: data.discountType,
      discountValue: new Prisma.Decimal(data.discountValue ?? 0),
      total: new Prisma.Decimal(total),
      professionalId: data.professionalId || null,
      estimatedDate: data.estimatedDate ? new Date(data.estimatedDate) : null,
      notes: data.notes || null,
      odontogramFindingId: data.odontogramFindingId || null,
      createdById: actorUserId
    }
  });
  await auditTreatment("TREATMENT_PROCEDURE_CREATED", tenant, actorUserId, requestId, plan.patientId, { planId: plan.id, procedureId: procedure.id });
  return procedure;
}

export async function updateTreatmentProcedure(tenant: TenantContext, actorUserId: string, requestId: string, procedureId: string, input: TreatmentProcedureInput) {
  await requirePermission(tenant, { module: "treatments", action: PermissionAction.UPDATE, scope: PermissionScope.CLINIC });
  const current = await prisma.treatmentProcedure.findFirst({
    where: { id: procedureId, organizationId: tenant.organizationId, clinicId: tenant.clinicId },
    include: { treatmentPlan: true }
  });
  if (!current) throw new NotFoundError("Procedimiento no encontrado");
  if (["CANCELLED", "COMPLETED"].includes(current.status)) throw new AccessDeniedError("Este procedimiento ya no permite edicion directa");
  if (["CANCELLED", "COMPLETED"].includes(current.treatmentPlan.status)) throw new AccessDeniedError("Este plan no permite editar procedimientos");

  const data = treatmentProcedureInputSchema.parse(input);
  if (data.professionalId) await assertProfessionalInTenant(tenant, data.professionalId);
  if (data.odontogramFindingId) await assertFindingInTenant(tenant, current.treatmentPlan.patientId, data.odontogramFindingId);
  const total = calculateProcedureTotal(data.quantity, data.unitPrice, data.discountType, data.discountValue ?? 0);

  const procedure = await prisma.treatmentProcedure.update({
    where: { id: current.id },
    data: {
      name: data.name,
      internalCode: data.internalCode || null,
      description: data.description || null,
      toothNumber: data.toothNumber ? Number(data.toothNumber) : null,
      surface: data.surface ? data.surface as DentalSurface : null,
      quantity: new Prisma.Decimal(data.quantity),
      unitPrice: new Prisma.Decimal(data.unitPrice),
      discountType: data.discountType,
      discountValue: new Prisma.Decimal(data.discountValue ?? 0),
      total: new Prisma.Decimal(total),
      professionalId: data.professionalId || null,
      estimatedDate: data.estimatedDate ? new Date(data.estimatedDate) : null,
      notes: data.notes || null,
      odontogramFindingId: data.odontogramFindingId || null,
      updatedById: actorUserId
    }
  });
  await auditTreatment("TREATMENT_PROCEDURE_UPDATED", tenant, actorUserId, requestId, current.treatmentPlan.patientId, { planId: current.treatmentPlanId, procedureId: procedure.id });
  return procedure;
}

export async function changeTreatmentProcedureStatus(tenant: TenantContext, actorUserId: string, requestId: string, procedureId: string, status: TreatmentProcedureStatus) {
  await requirePermission(tenant, { module: "treatments", action: PermissionAction.UPDATE, scope: PermissionScope.CLINIC });
  const procedure = await prisma.treatmentProcedure.findFirst({ where: { id: procedureId, organizationId: tenant.organizationId, clinicId: tenant.clinicId }, include: { treatmentPlan: true } });
  if (!procedure) throw new NotFoundError("Procedimiento no encontrado");
  assertTreatmentProcedureTransition(procedure.status, status);
  const updated = await prisma.treatmentProcedure.update({
    where: { id: procedure.id },
    data: { status, performedAt: status === "COMPLETED" ? new Date() : procedure.performedAt, updatedById: actorUserId }
  });
  await auditTreatment(status === "COMPLETED" ? "TREATMENT_PROCEDURE_COMPLETED" : "TREATMENT_PROCEDURE_STATUS_CHANGED", tenant, actorUserId, requestId, procedure.treatmentPlan.patientId, { planId: procedure.treatmentPlanId, procedureId: procedure.id, status });
  return updated;
}

export async function completeTreatmentProcedure(tenant: TenantContext, actorUserId: string, requestId: string, procedureId: string) {
  return changeTreatmentProcedureStatus(tenant, actorUserId, requestId, procedureId, "COMPLETED");
}

export async function cancelTreatmentProcedure(tenant: TenantContext, actorUserId: string, requestId: string, procedureId: string) {
  return changeTreatmentProcedureStatus(tenant, actorUserId, requestId, procedureId, "CANCELLED");
}

async function getTreatmentPlanRecord(tenant: TenantContext, planId: string) {
  const plan = await prisma.treatmentPlan.findFirst({ where: { id: planId, organizationId: tenant.organizationId, clinicId: tenant.clinicId } });
  if (!plan) throw new NotFoundError("Plan de tratamiento no encontrado");
  return plan;
}

async function assertPatientInTenant(tenant: TenantContext, patientId: string) {
  const patient = await prisma.patient.findFirst({ where: { id: patientId, organizationId: tenant.organizationId, clinicId: tenant.clinicId } });
  if (!patient) throw new NotFoundError("Paciente no encontrado en el tenant activo");
}

async function assertProfessionalInTenant(tenant: TenantContext, professionalId: string) {
  const membership = await prisma.membership.findFirst({ where: { userId: professionalId, organizationId: tenant.organizationId, clinicId: tenant.clinicId, status: "ACTIVE", role: { code: "PROFESSIONAL" } } });
  if (!membership) throw new AccessDeniedError("Profesional fuera del tenant activo");
}

async function assertFindingInTenant(tenant: TenantContext, patientId: string, findingId: string) {
  const finding = await prisma.odontogramEntry.findFirst({ where: { id: findingId, organizationId: tenant.organizationId, clinicId: tenant.clinicId, patientId, voidedAt: null } });
  if (!finding) throw new AccessDeniedError("Este hallazgo pertenece a otro paciente o tenant");
}

async function auditTreatment(action: Extract<AuditAction,
  "TREATMENT_PLAN_CREATED" | "TREATMENT_PLAN_UPDATED" | "TREATMENT_PLAN_STATUS_CHANGED" | "TREATMENT_PLAN_CANCELLED" |
  "TREATMENT_PROCEDURE_CREATED" | "TREATMENT_PROCEDURE_UPDATED" | "TREATMENT_PROCEDURE_STATUS_CHANGED" | "TREATMENT_PROCEDURE_COMPLETED">,
  tenant: TenantContext,
  actorUserId: string,
  requestId: string,
  patientId: string,
  metadata: Prisma.InputJsonObject
) {
  return appendAuditEvent({ action, actorUserId, organizationId: tenant.organizationId, clinicId: tenant.clinicId, requestId, module: "treatments", metadata: { patientId, ...metadata } });
}
