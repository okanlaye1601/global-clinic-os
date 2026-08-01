import { AuditAction, PaymentMethodType, PermissionAction, PermissionScope, Prisma } from "@prisma/client";
import { prisma } from "@/shared/db/prisma";
import { AccessDeniedError, NotFoundError } from "@/shared/errors/app-error";
import { requirePermission } from "@/shared/rbac/permissions";
import type { TenantContext } from "@/shared/tenant/tenant-context";
import {
  assertAllocationWithinPayment,
  assertPaymentWithinBalance,
  calculateBalance,
  cancelPaymentInputSchema,
  financialStatus,
  paymentInputSchema,
  receiptNumber,
  type CancelPaymentInput,
  type PaymentInput
} from "@/modules/payments/domain/payment";

const paymentInclude = {
  patient: true,
  budget: true,
  treatmentPlan: true,
  paymentMethod: true,
  createdBy: true,
  cancelledBy: true,
  allocations: { include: { budget: true, budgetItem: true, treatmentProcedure: true, treatmentPlan: true } }
};

export async function listPatientPayments(tenant: TenantContext, patientId: string) {
  await requirePermission(tenant, { module: "payments", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  await assertPatientInTenant(tenant, patientId);
  return prisma.payment.findMany({
    where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, patientId },
    include: paymentInclude,
    orderBy: { paidAt: "desc" }
  });
}

export async function getPayment(tenant: TenantContext, paymentId: string) {
  await requirePermission(tenant, { module: "payments", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  const payment = await prisma.payment.findFirst({
    where: { id: paymentId, organizationId: tenant.organizationId, clinicId: tenant.clinicId },
    include: paymentInclude
  });
  if (!payment) throw new NotFoundError("Pago no encontrado");
  return payment;
}

export async function createPayment(tenant: TenantContext, actorUserId: string, requestId: string, input: PaymentInput) {
  await requirePermission(tenant, { module: "payments", action: PermissionAction.CREATE, scope: PermissionScope.CLINIC });
  const data = paymentInputSchema.parse(input);

  return prisma.$transaction(async (tx) => {
    const patient = await tx.patient.findFirst({ where: { id: data.patientId, organizationId: tenant.organizationId, clinicId: tenant.clinicId } });
    if (!patient) throw new NotFoundError("Paciente no encontrado en el tenant activo");

    const method = await tx.paymentMethod.findFirst({
      where: { id: data.paymentMethodId, organizationId: tenant.organizationId, OR: [{ clinicId: tenant.clinicId }, { clinicId: null }], active: true }
    });
    if (!method) throw new NotFoundError("Metodo de pago no disponible");
    if (method.requiresReference && !data.reference) throw new AccessDeniedError("La referencia es obligatoria para este metodo de pago");

    const cashSession = method.type === PaymentMethodType.CASH
      ? await tx.cashSession.findFirst({ where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, status: "OPEN" }, orderBy: { openedAt: "desc" } })
      : null;
    if (method.type === PaymentMethodType.CASH && !cashSession) throw new AccessDeniedError("No se pueden registrar pagos en efectivo sin caja abierta");

    const receipt = await nextReceiptNumber(tx, tenant.clinicId);
    const allocationData = await buildAllocations(tx, tenant, data.patientId, Number(data.amount), data.budgetId || undefined, data.treatmentPlanId || undefined);
    assertAllocationWithinPayment(Number(data.amount), allocationData.map((allocation) => ({ amount: Number(allocation.amount) })));

    const payment = await tx.payment.create({
      data: {
        organizationId: tenant.organizationId,
        clinicId: tenant.clinicId,
        patientId: data.patientId,
        budgetId: data.budgetId || null,
        treatmentPlanId: data.treatmentPlanId || null,
        cashSessionId: cashSession?.id ?? null,
        amount: new Prisma.Decimal(data.amount),
        currency: data.currency,
        paymentMethodId: data.paymentMethodId,
        receiptNumber: receipt,
        reference: data.reference || null,
        notes: data.notes || null,
        paidAt: data.paidAt ? new Date(data.paidAt) : new Date(),
        createdById: actorUserId,
        allocations: { create: allocationData }
      },
      include: paymentInclude
    });

    await tx.auditEvent.create({
      data: auditData("PAYMENT_CREATED", tenant, actorUserId, requestId, "payments", { patientId: data.patientId, paymentId: payment.id, amount: String(payment.amount), currency: payment.currency, receiptNumber: payment.receiptNumber })
    });
    if (payment.allocations.length) {
      await tx.auditEvent.create({
        data: auditData("PAYMENT_ALLOCATED", tenant, actorUserId, requestId, "payments", { patientId: data.patientId, paymentId: payment.id, allocations: payment.allocations.map((allocation) => allocation.id) })
      });
    }
    return payment;
  });
}

export async function cancelPayment(tenant: TenantContext, actorUserId: string, requestId: string, paymentId: string, input: CancelPaymentInput) {
  await requirePermission(tenant, { module: "payments", action: PermissionAction.DELETE, scope: PermissionScope.CLINIC });
  const data = cancelPaymentInputSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const payment = await tx.payment.findFirst({
      where: { id: paymentId, organizationId: tenant.organizationId, clinicId: tenant.clinicId },
      include: { cashSession: true }
    });
    if (!payment) throw new NotFoundError("Pago no encontrado");
    if (payment.status === "CANCELLED") throw new AccessDeniedError("El pago ya fue anulado");
    if (payment.cashSession?.status === "CLOSED") throw new AccessDeniedError("No se puede anular directamente un pago de una caja cerrada");

    const updated = await tx.payment.update({
      where: { id: payment.id },
      data: { status: "CANCELLED", cancelledAt: new Date(), cancelledById: actorUserId, cancellationReason: data.reason },
      include: paymentInclude
    });
    await tx.auditEvent.create({
      data: auditData("PAYMENT_CANCELLED", tenant, actorUserId, requestId, "payments", { patientId: payment.patientId, paymentId: payment.id, reason: data.reason })
    });
    return updated;
  });
}

export async function registerPaymentReceiptGenerated(tenant: TenantContext, actorUserId: string, requestId: string, paymentId: string) {
  await requirePermission(tenant, { module: "payments", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  const payment = await prisma.payment.update({
    where: { id: (await getPayment(tenant, paymentId)).id },
    data: { receiptGeneratedAt: new Date() },
    include: paymentInclude
  });
  await prisma.auditEvent.create({
    data: auditData("PAYMENT_RECEIPT_GENERATED", tenant, actorUserId, requestId, "payments", { patientId: payment.patientId, paymentId: payment.id, receiptNumber: payment.receiptNumber })
  });
  return payment;
}

export async function getBudgetPaymentSummary(tenant: TenantContext, budgetId: string) {
  await requirePermission(tenant, { module: "payments", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  const budget = await prisma.budget.findFirst({
    where: { id: budgetId, organizationId: tenant.organizationId, clinicId: tenant.clinicId },
    include: {
      items: true,
      payments: { where: { status: "COMPLETED" }, include: { allocations: true } }
    }
  });
  if (!budget) throw new NotFoundError("Presupuesto no encontrado");
  const acceptedTotal = acceptedBudgetTotal(budget);
  const paid = budget.payments.reduce((sum, payment) => sum + Number(payment.amount), 0);
  return { acceptedTotal, paid, balance: calculateBalance(acceptedTotal, paid), status: financialStatus(acceptedTotal, paid), currency: budget.currency };
}

export async function getPatientAccountStatement(tenant: TenantContext, patientId: string) {
  await requirePermission(tenant, { module: "payments", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  await assertPatientInTenant(tenant, patientId);
  const [budgets, payments] = await Promise.all([
    prisma.budget.findMany({
      where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, patientId, status: { in: ["ACCEPTED", "PARTIALLY_ACCEPTED"] } },
      include: { items: true, payments: { where: { status: "COMPLETED" } } },
      orderBy: { createdAt: "desc" }
    }),
    prisma.payment.findMany({
      where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, patientId },
      include: paymentInclude,
      orderBy: { paidAt: "desc" }
    })
  ]);

  const commitments = budgets.map((budget) => {
    const total = acceptedBudgetTotal(budget);
    const paid = budget.payments.reduce((sum, payment) => sum + Number(payment.amount), 0);
    return { budget, total, paid, balance: calculateBalance(total, paid), status: financialStatus(total, paid) };
  });
  const totalPaid = payments.filter((payment) => payment.status === "COMPLETED").reduce((sum, payment) => sum + Number(payment.amount), 0);
  const totalBalance = commitments.reduce((sum, item) => sum + item.balance, 0);
  return { commitments, payments, totalPaid, totalBalance, lastPayment: payments.find((payment) => payment.status === "COMPLETED") ?? null };
}

async function buildAllocations(tx: Prisma.TransactionClient, tenant: TenantContext, patientId: string, amount: number, budgetId?: string, treatmentPlanId?: string) {
  if (budgetId) {
    const budget = await tx.budget.findFirst({
      where: { id: budgetId, organizationId: tenant.organizationId, clinicId: tenant.clinicId, patientId, status: { in: ["ACCEPTED", "PARTIALLY_ACCEPTED"] } },
      include: {
        items: { include: { paymentAllocations: { where: { payment: { status: "COMPLETED" } } } } },
        payments: { where: { status: "COMPLETED" } }
      }
    });
    if (!budget) throw new AccessDeniedError("Este presupuesto no pertenece al paciente o no esta aceptado");
    const total = acceptedBudgetTotal(budget);
    const paid = budget.payments.reduce((sum, payment) => sum + Number(payment.amount), 0);
    const balance = calculateBalance(total, paid);
    assertPaymentWithinBalance(amount, balance);

    let remaining = amount;
    return budget.items
      .filter((item) => budget.status === "ACCEPTED" || item.status === "ACCEPTED")
      .flatMap((item) => {
        if (remaining <= 0) return [];
        const itemPaid = item.paymentAllocations.reduce((sum, allocation) => sum + Number(allocation.amount), 0);
        const itemBalance = calculateBalance(Number(item.total), itemPaid);
        const allocated = Math.min(remaining, itemBalance);
        remaining = Number((remaining - allocated).toFixed(2));
        return allocated > 0 ? [{
          organizationId: tenant.organizationId,
          clinicId: tenant.clinicId,
          budgetId: budget.id,
          budgetItemId: item.id,
          treatmentPlanId: budget.treatmentPlanId,
          treatmentProcedureId: item.treatmentProcedureId,
          amount: new Prisma.Decimal(allocated)
        }] : [];
      });
  }

  if (treatmentPlanId) {
    const plan = await tx.treatmentPlan.findFirst({ where: { id: treatmentPlanId, organizationId: tenant.organizationId, clinicId: tenant.clinicId, patientId } });
    if (!plan) throw new AccessDeniedError("Este tratamiento no pertenece al paciente");
    return [{ organizationId: tenant.organizationId, clinicId: tenant.clinicId, treatmentPlanId: plan.id, amount: new Prisma.Decimal(amount) }];
  }

  return [];
}

function acceptedBudgetTotal(budget: { status: string; total: unknown; items: Array<{ status: string; total: unknown }> }) {
  if (budget.status === "PARTIALLY_ACCEPTED") {
    return budget.items.filter((item) => item.status === "ACCEPTED").reduce((sum, item) => sum + Number(item.total), 0);
  }
  return Number(budget.total);
}

async function assertPatientInTenant(tenant: TenantContext, patientId: string) {
  const patient = await prisma.patient.findFirst({ where: { id: patientId, organizationId: tenant.organizationId, clinicId: tenant.clinicId } });
  if (!patient) throw new NotFoundError("Paciente no encontrado en el tenant activo");
}

async function nextReceiptNumber(tx: Prisma.TransactionClient, clinicId: string) {
  const year = new Date().getFullYear();
  const count = await tx.payment.count({ where: { clinicId, receiptNumber: { startsWith: `REC-${year}-` } } });
  return receiptNumber(year, count + 1);
}

function auditData(action: AuditAction, tenant: TenantContext, actorUserId: string, requestId: string, module: string, metadata: Prisma.InputJsonObject): Prisma.AuditEventCreateInput {
  return { action, actorUser: { connect: { id: actorUserId } }, organization: { connect: { id: tenant.organizationId } }, clinic: { connect: { id: tenant.clinicId } }, requestId, module, metadata };
}
