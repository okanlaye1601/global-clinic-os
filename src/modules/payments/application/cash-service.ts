import { AuditAction, CashMovementType, PermissionAction, PermissionScope, Prisma } from "@prisma/client";
import { prisma } from "@/shared/db/prisma";
import { AccessDeniedError, NotFoundError } from "@/shared/errors/app-error";
import { requirePermission } from "@/shared/rbac/permissions";
import type { TenantContext } from "@/shared/tenant/tenant-context";
import {
  calculateCashDifference,
  calculateCashExpected,
  cashMovementInputSchema,
  cashSessionCloseSchema,
  cashSessionOpenSchema,
  type CashMovementInput,
  type CashSessionCloseInput,
  type CashSessionOpenInput
} from "@/modules/payments/domain/payment";

export async function getCurrentCashSession(tenant: TenantContext) {
  await requirePermission(tenant, { module: "cash", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  return prisma.cashSession.findFirst({
    where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, status: "OPEN" },
    include: { openedBy: true, closedBy: true, movements: { include: { createdBy: true }, orderBy: { createdAt: "desc" } }, payments: { include: { paymentMethod: true, patient: true }, orderBy: { paidAt: "desc" } } },
    orderBy: { openedAt: "desc" }
  });
}

export async function openCashSession(tenant: TenantContext, actorUserId: string, requestId: string, input: CashSessionOpenInput) {
  await requirePermission(tenant, { module: "cash", action: PermissionAction.CREATE, scope: PermissionScope.CLINIC });
  const data = cashSessionOpenSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const open = await tx.cashSession.findFirst({ where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, status: "OPEN" } });
    if (open) throw new AccessDeniedError("Ya existe una caja abierta para esta clinica");
    const session = await tx.cashSession.create({
      data: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, openedById: actorUserId, openingAmount: new Prisma.Decimal(data.openingAmount), notes: data.notes || null },
      include: { openedBy: true, closedBy: true, movements: true, payments: true }
    });
    await tx.auditEvent.create({ data: auditData("CASH_SESSION_OPENED", tenant, actorUserId, requestId, { cashSessionId: session.id, openingAmount: String(session.openingAmount) }) });
    return session;
  });
}

export async function closeCashSession(tenant: TenantContext, actorUserId: string, requestId: string, cashSessionId: string, input: CashSessionCloseInput) {
  await requirePermission(tenant, { module: "cash", action: PermissionAction.UPDATE, scope: PermissionScope.CLINIC });
  const data = cashSessionCloseSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const session = await tx.cashSession.findFirst({
      where: { id: cashSessionId, organizationId: tenant.organizationId, clinicId: tenant.clinicId },
      include: { payments: { where: { status: "COMPLETED", paymentMethod: { type: "CASH" } } }, movements: true }
    });
    if (!session) throw new NotFoundError("Caja no encontrada");
    if (session.status === "CLOSED") throw new AccessDeniedError("La caja ya esta cerrada");
    const cashPayments = session.payments.reduce((sum, payment) => sum + Number(payment.amount), 0);
    const income = movementsAmount(session.movements, "INCOME");
    const expense = movementsAmount(session.movements, "EXPENSE");
    const adjustment = movementsAmount(session.movements, "ADJUSTMENT");
    const expected = calculateCashExpected(Number(session.openingAmount), cashPayments, income, expense, adjustment);
    const difference = calculateCashDifference(data.closingAmount, expected);
    const closed = await tx.cashSession.update({
      where: { id: session.id },
      data: { status: "CLOSED", closedById: actorUserId, closedAt: new Date(), closingAmount: new Prisma.Decimal(data.closingAmount), expectedAmount: new Prisma.Decimal(expected), difference: new Prisma.Decimal(difference), notes: data.notes || session.notes },
      include: { openedBy: true, closedBy: true, movements: true, payments: true }
    });
    await tx.auditEvent.create({ data: auditData("CASH_SESSION_CLOSED", tenant, actorUserId, requestId, { cashSessionId: closed.id, expectedAmount: String(closed.expectedAmount), difference: String(closed.difference) }) });
    return closed;
  });
}

export async function createCashMovement(tenant: TenantContext, actorUserId: string, requestId: string, cashSessionId: string, input: CashMovementInput) {
  await requirePermission(tenant, { module: "cash", action: PermissionAction.CREATE, scope: PermissionScope.CLINIC });
  const data = cashMovementInputSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    const session = await tx.cashSession.findFirst({ where: { id: cashSessionId, organizationId: tenant.organizationId, clinicId: tenant.clinicId } });
    if (!session) throw new NotFoundError("Caja no encontrada");
    if (session.status === "CLOSED") throw new AccessDeniedError("No se pueden editar movimientos de una caja cerrada");
    const movement = await tx.cashMovement.create({
      data: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, cashSessionId: session.id, type: data.type, amount: new Prisma.Decimal(data.amount), description: data.description, createdById: actorUserId },
      include: { createdBy: true }
    });
    await tx.auditEvent.create({ data: auditData("CASH_MOVEMENT_CREATED", tenant, actorUserId, requestId, { cashSessionId: session.id, cashMovementId: movement.id, amount: String(movement.amount), type: movement.type }) });
    return movement;
  });
}

export async function listCashMovements(tenant: TenantContext, cashSessionId: string) {
  await requirePermission(tenant, { module: "cash", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  return prisma.cashMovement.findMany({ where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, cashSessionId }, include: { createdBy: true }, orderBy: { createdAt: "desc" } });
}

function movementsAmount(movements: Array<{ type: CashMovementType; amount: unknown }>, type: CashMovementType) {
  return movements.filter((movement) => movement.type === type).reduce((sum, movement) => sum + Number(movement.amount), 0);
}

function auditData(action: AuditAction, tenant: TenantContext, actorUserId: string, requestId: string, metadata: Prisma.InputJsonObject): Prisma.AuditEventCreateInput {
  return { action, actorUser: { connect: { id: actorUserId } }, organization: { connect: { id: tenant.organizationId } }, clinic: { connect: { id: tenant.clinicId } }, requestId, module: "cash", metadata };
}
