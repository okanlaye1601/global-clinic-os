import { AuditAction, BudgetItemStatus, PermissionAction, PermissionScope, Prisma, TreatmentProcedureStatus } from "@prisma/client";
import { prisma } from "@/shared/db/prisma";
import { AccessDeniedError, NotFoundError } from "@/shared/errors/app-error";
import { appendAuditEvent } from "@/modules/audit/application/audit-service";
import { requirePermission } from "@/shared/rbac/permissions";
import type { TenantContext } from "@/shared/tenant/tenant-context";
import {
  assertBudgetAcceptable,
  assertBudgetEditable,
  budgetAcceptanceSchema,
  budgetTermsSchema,
  calculateBudgetTotal,
  calculateProcedureBudgetItemTotal,
  resolveBudgetStatusFromItems,
  type BudgetAcceptanceInput,
  type BudgetTermsInput
} from "@/modules/budgets/domain/budget";

const budgetInclude = {
  patient: true,
  treatmentPlan: { include: { professional: true } },
  createdBy: true,
  updatedBy: true,
  items: {
    include: { treatmentProcedure: { include: { professional: true, odontogramFinding: true } } },
    orderBy: { createdAt: "asc" as const }
  }
};

export async function listPatientBudgets(tenant: TenantContext, patientId: string) {
  await requirePermission(tenant, { module: "budgets", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  await assertPatientInTenant(tenant, patientId);
  return prisma.budget.findMany({
    where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, patientId },
    include: budgetInclude,
    orderBy: [{ createdAt: "desc" }, { version: "desc" }]
  });
}

export async function getBudget(tenant: TenantContext, budgetId: string) {
  await requirePermission(tenant, { module: "budgets", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  const budget = await prisma.budget.findFirst({
    where: { id: budgetId, organizationId: tenant.organizationId, clinicId: tenant.clinicId },
    include: budgetInclude
  });
  if (!budget) throw new NotFoundError("Presupuesto no encontrado");
  return budget;
}

export async function generateBudgetFromTreatmentPlan(tenant: TenantContext, actorUserId: string, requestId: string, treatmentPlanId: string, input?: Partial<BudgetTermsInput>) {
  await requirePermission(tenant, { module: "budgets", action: PermissionAction.CREATE, scope: PermissionScope.CLINIC });
  const plan = await prisma.treatmentPlan.findFirst({
    where: { id: treatmentPlanId, organizationId: tenant.organizationId, clinicId: tenant.clinicId },
    include: { patient: true, procedures: { orderBy: { createdAt: "asc" } } }
  });
  if (!plan) throw new NotFoundError("Plan de tratamiento no encontrado");
  if (!plan.procedures.length) throw new AccessDeniedError("El plan no tiene procedimientos para presupuestar");

  const terms = budgetTermsSchema.parse({
    notes: input?.notes ?? plan.notes ?? "",
    discount: input?.discount ?? 0,
    tax: input?.tax ?? 0,
    expiresAt: input?.expiresAt ?? defaultExpirationDate()
  });

  const number = await nextBudgetNumber(tenant.clinicId);
  const subtotal = plan.procedures.reduce((sum, procedure) => sum + Number(procedure.total), 0);
  const total = calculateBudgetTotal(subtotal, terms.discount, terms.tax);

  const budget = await prisma.budget.create({
    data: {
      organizationId: tenant.organizationId,
      clinicId: tenant.clinicId,
      patientId: plan.patientId,
      treatmentPlanId: plan.id,
      budgetNumber: number,
      title: `Presupuesto - ${plan.name}`,
      notes: terms.notes || null,
      subtotal: new Prisma.Decimal(subtotal),
      discount: new Prisma.Decimal(terms.discount),
      tax: new Prisma.Decimal(terms.tax),
      total: new Prisma.Decimal(total),
      expiresAt: new Date(terms.expiresAt),
      createdById: actorUserId,
      items: {
        create: plan.procedures.map((procedure) => {
          const itemTotal = calculateProcedureBudgetItemTotal(Number(procedure.quantity), Number(procedure.unitPrice), procedure.discountType, Number(procedure.discountValue ?? 0));
          return {
            treatmentProcedureId: procedure.id,
            description: procedure.description || procedure.name,
            quantity: procedure.quantity,
            unitPrice: procedure.unitPrice,
            discount: new Prisma.Decimal(itemTotal.discount),
            total: new Prisma.Decimal(itemTotal.total)
          };
        })
      }
    },
    include: budgetInclude
  });

  await auditBudget("BUDGET_CREATED", tenant, actorUserId, requestId, plan.patientId, { budgetId: budget.id, treatmentPlanId: plan.id, budgetNumber: budget.budgetNumber, version: budget.version });
  return budget;
}

export async function updateBudgetTerms(tenant: TenantContext, actorUserId: string, requestId: string, budgetId: string, input: BudgetTermsInput) {
  await requirePermission(tenant, { module: "budgets", action: PermissionAction.UPDATE, scope: PermissionScope.CLINIC });
  assertNotReception(tenant);
  const current = await getBudgetRecord(tenant, budgetId);
  assertBudgetEditable(current.status);
  const terms = budgetTermsSchema.parse(input);
  const subtotal = Number(current.subtotal);
  const total = calculateBudgetTotal(subtotal, terms.discount, terms.tax);

  if (current.status === "SENT") {
    return createBudgetVersion(tenant, actorUserId, requestId, current.id, terms, total);
  }

  const budget = await prisma.budget.update({
    where: { id: current.id },
    data: {
      notes: terms.notes || null,
      discount: new Prisma.Decimal(terms.discount),
      tax: new Prisma.Decimal(terms.tax),
      total: new Prisma.Decimal(total),
      expiresAt: new Date(terms.expiresAt),
      updatedById: actorUserId
    },
    include: budgetInclude
  });
  await auditBudget("BUDGET_UPDATED", tenant, actorUserId, requestId, budget.patientId, { budgetId: budget.id, budgetNumber: budget.budgetNumber, version: budget.version });
  return budget;
}

export async function sendBudget(tenant: TenantContext, actorUserId: string, requestId: string, budgetId: string) {
  await requirePermission(tenant, { module: "budgets", action: PermissionAction.UPDATE, scope: PermissionScope.CLINIC });
  const current = await getBudgetRecord(tenant, budgetId);
  assertBudgetEditable(current.status);
  if (current.expiresAt < new Date()) throw new AccessDeniedError("No puedes enviar un presupuesto expirado");
  const budget = await prisma.budget.update({
    where: { id: current.id },
    data: { status: "SENT", sentAt: new Date(), updatedById: actorUserId },
    include: budgetInclude
  });
  await auditBudget("BUDGET_SENT", tenant, actorUserId, requestId, budget.patientId, { budgetId: budget.id, budgetNumber: budget.budgetNumber, version: budget.version });
  return budget;
}

export async function acceptBudget(tenant: TenantContext, actorUserId: string, requestId: string, budgetId: string, input: BudgetAcceptanceInput) {
  await requirePermission(tenant, { module: "budgets", action: PermissionAction.UPDATE, scope: PermissionScope.CLINIC });
  assertNotReception(tenant);
  const accepted = budgetAcceptanceSchema.parse(input);
  const current = await getBudget(tenant, budgetId);
  assertBudgetAcceptable(current.status, current.expiresAt);
  const itemIds = new Set(current.items.map((item) => item.id));
  if (accepted.acceptedItemIds.some((itemId) => !itemIds.has(itemId))) throw new AccessDeniedError("Seleccion de procedimientos invalida");

  const acceptedIds = new Set(accepted.acceptedItemIds);
  const nextItems = current.items.map((item) => ({
    id: item.id,
    status: acceptedIds.has(item.id) ? "ACCEPTED" as BudgetItemStatus : "REJECTED" as BudgetItemStatus,
    treatmentProcedureId: item.treatmentProcedureId
  }));
  const status = resolveBudgetStatusFromItems(nextItems);

  const budget = await prisma.$transaction(async (tx) => {
    for (const item of nextItems) {
      await tx.budgetItem.update({ where: { id: item.id }, data: { status: item.status } });
    }

    const procedureIds = nextItems.filter((item) => item.status === "ACCEPTED").map((item) => item.treatmentProcedureId);
    if (procedureIds.length) {
      await tx.treatmentProcedure.updateMany({
        where: { id: { in: procedureIds }, organizationId: tenant.organizationId, clinicId: tenant.clinicId, status: TreatmentProcedureStatus.PENDING },
        data: { status: TreatmentProcedureStatus.SCHEDULED, updatedById: actorUserId }
      });
    }

    await tx.treatmentPlan.update({
      where: { id: current.treatmentPlanId },
      data: current.treatmentPlan.status === "DRAFT" || current.treatmentPlan.status === "PROPOSED"
        ? { status: "ACCEPTED", acceptedAt: new Date(), updatedById: actorUserId }
        : { updatedById: actorUserId }
    });

    return tx.budget.update({
      where: { id: current.id },
      data: { status, acceptedAt: new Date(), updatedById: actorUserId },
      include: budgetInclude
    });
  });

  await auditBudget(status === "ACCEPTED" ? "BUDGET_ACCEPTED" : "BUDGET_PARTIALLY_ACCEPTED", tenant, actorUserId, requestId, budget.patientId, {
    budgetId: budget.id,
    budgetNumber: budget.budgetNumber,
    version: budget.version,
    acceptedItemIds: accepted.acceptedItemIds
  });
  return budget;
}

export async function rejectBudget(tenant: TenantContext, actorUserId: string, requestId: string, budgetId: string) {
  await requirePermission(tenant, { module: "budgets", action: PermissionAction.UPDATE, scope: PermissionScope.CLINIC });
  assertNotReception(tenant);
  const current = await getBudgetRecord(tenant, budgetId);
  assertBudgetAcceptable(current.status, current.expiresAt);
  const budget = await prisma.budget.update({
    where: { id: current.id },
    data: { status: "REJECTED", rejectedAt: new Date(), updatedById: actorUserId, items: { updateMany: { where: {}, data: { status: "REJECTED" } } } },
    include: budgetInclude
  });
  await auditBudget("BUDGET_REJECTED", tenant, actorUserId, requestId, budget.patientId, { budgetId: budget.id, budgetNumber: budget.budgetNumber, version: budget.version });
  return budget;
}

export async function markBudgetExpired(tenant: TenantContext, actorUserId: string, requestId: string, budgetId: string) {
  await requirePermission(tenant, { module: "budgets", action: PermissionAction.UPDATE, scope: PermissionScope.CLINIC });
  assertNotReception(tenant);
  const current = await getBudgetRecord(tenant, budgetId);
  if (["ACCEPTED", "PARTIALLY_ACCEPTED", "REJECTED"].includes(current.status)) throw new AccessDeniedError("Este presupuesto ya esta cerrado");
  const budget = await prisma.budget.update({
    where: { id: current.id },
    data: { status: "EXPIRED", updatedById: actorUserId },
    include: budgetInclude
  });
  await auditBudget("BUDGET_EXPIRED", tenant, actorUserId, requestId, budget.patientId, { budgetId: budget.id, budgetNumber: budget.budgetNumber, version: budget.version });
  return budget;
}

export async function registerBudgetPdfGenerated(tenant: TenantContext, actorUserId: string, requestId: string, budgetId: string) {
  await requirePermission(tenant, { module: "budgets", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  const current = await getBudgetRecord(tenant, budgetId);
  const budget = await prisma.budget.update({
    where: { id: current.id },
    data: { pdfGeneratedAt: new Date() },
    include: budgetInclude
  });
  await auditBudget("BUDGET_PDF_GENERATED", tenant, actorUserId, requestId, budget.patientId, { budgetId: budget.id, budgetNumber: budget.budgetNumber, version: budget.version });
  return budget;
}

async function createBudgetVersion(tenant: TenantContext, actorUserId: string, requestId: string, budgetId: string, terms: BudgetTermsInput, total: number) {
  const current = await getBudget(tenant, budgetId);
  const latest = await prisma.budget.findFirst({
    where: { clinicId: tenant.clinicId, budgetNumber: current.budgetNumber },
    orderBy: { version: "desc" }
  });
  const version = (latest?.version ?? current.version) + 1;
  const budget = await prisma.budget.create({
    data: {
      organizationId: tenant.organizationId,
      clinicId: tenant.clinicId,
      patientId: current.patientId,
      treatmentPlanId: current.treatmentPlanId,
      budgetNumber: current.budgetNumber,
      version,
      title: current.title,
      notes: terms.notes || null,
      subtotal: current.subtotal,
      discount: new Prisma.Decimal(terms.discount),
      tax: new Prisma.Decimal(terms.tax),
      total: new Prisma.Decimal(total),
      currency: current.currency,
      expiresAt: new Date(terms.expiresAt),
      createdById: actorUserId,
      items: {
        create: current.items.map((item) => ({
          treatmentProcedureId: item.treatmentProcedureId,
          description: item.description,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          discount: item.discount,
          total: item.total,
          status: "INCLUDED"
        }))
      }
    },
    include: budgetInclude
  });
  await auditBudget("BUDGET_VERSION_CREATED", tenant, actorUserId, requestId, budget.patientId, { previousBudgetId: current.id, budgetId: budget.id, budgetNumber: budget.budgetNumber, version: budget.version });
  return budget;
}

async function getBudgetRecord(tenant: TenantContext, budgetId: string) {
  const budget = await prisma.budget.findFirst({ where: { id: budgetId, organizationId: tenant.organizationId, clinicId: tenant.clinicId }, include: { treatmentPlan: true } });
  if (!budget) throw new NotFoundError("Presupuesto no encontrado");
  return budget;
}

async function assertPatientInTenant(tenant: TenantContext, patientId: string) {
  const patient = await prisma.patient.findFirst({ where: { id: patientId, organizationId: tenant.organizationId, clinicId: tenant.clinicId } });
  if (!patient) throw new NotFoundError("Paciente no encontrado en el tenant activo");
}

async function nextBudgetNumber(clinicId: string) {
  const count = await prisma.budget.count({ where: { clinicId } });
  return `PRES-${String(count + 1).padStart(4, "0")}`;
}

function defaultExpirationDate() {
  const date = new Date();
  date.setDate(date.getDate() + 15);
  return date.toISOString().slice(0, 10);
}

function assertNotReception(tenant: TenantContext) {
  if (tenant.roleCode === "RECEPTION") throw new AccessDeniedError("Recepcion solo puede leer y enviar presupuestos");
}

async function auditBudget(
  action: Extract<AuditAction,
    "BUDGET_CREATED" | "BUDGET_SENT" | "BUDGET_UPDATED" | "BUDGET_ACCEPTED" | "BUDGET_PARTIALLY_ACCEPTED" |
    "BUDGET_REJECTED" | "BUDGET_EXPIRED" | "BUDGET_PDF_GENERATED" | "BUDGET_VERSION_CREATED">,
  tenant: TenantContext,
  actorUserId: string,
  requestId: string,
  patientId: string,
  metadata: Prisma.InputJsonObject
) {
  return appendAuditEvent({ action, actorUserId, organizationId: tenant.organizationId, clinicId: tenant.clinicId, requestId, module: "budgets", metadata: { patientId, ...metadata } });
}
