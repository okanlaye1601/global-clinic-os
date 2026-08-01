import { AuditAction, PermissionAction, PermissionScope, Prisma } from "@prisma/client";
import { prisma } from "@/shared/db/prisma";
import { NotFoundError } from "@/shared/errors/app-error";
import { requirePermission } from "@/shared/rbac/permissions";
import type { TenantContext } from "@/shared/tenant/tenant-context";
import { paymentMethodInputSchema, type PaymentMethodInput } from "@/modules/payments/domain/payment";

export async function listPaymentMethods(tenant: TenantContext, includeInactive = false) {
  await requirePermission(tenant, { module: "paymentMethods", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  return prisma.paymentMethod.findMany({
    where: { organizationId: tenant.organizationId, OR: [{ clinicId: tenant.clinicId }, { clinicId: null }], ...(includeInactive ? {} : { active: true }) },
    orderBy: [{ active: "desc" }, { name: "asc" }]
  });
}

export async function createPaymentMethod(tenant: TenantContext, actorUserId: string, requestId: string, input: PaymentMethodInput) {
  await requirePermission(tenant, { module: "paymentMethods", action: PermissionAction.CREATE, scope: PermissionScope.CLINIC });
  const data = paymentMethodInputSchema.parse(input);
  const method = await prisma.paymentMethod.create({
    data: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, name: data.name, type: data.type, requiresReference: data.requiresReference, active: data.active }
  });
  await auditMethod("PAYMENT_METHOD_CREATED", tenant, actorUserId, requestId, { paymentMethodId: method.id, type: method.type });
  return method;
}

export async function updatePaymentMethod(tenant: TenantContext, actorUserId: string, requestId: string, methodId: string, input: PaymentMethodInput) {
  await requirePermission(tenant, { module: "paymentMethods", action: PermissionAction.UPDATE, scope: PermissionScope.CLINIC });
  const current = await prisma.paymentMethod.findFirst({ where: { id: methodId, organizationId: tenant.organizationId, OR: [{ clinicId: tenant.clinicId }, { clinicId: null }] } });
  if (!current) throw new NotFoundError("Metodo de pago no encontrado");
  const data = paymentMethodInputSchema.parse(input);
  const method = await prisma.paymentMethod.update({
    where: { id: current.id },
    data: { name: data.name, type: data.type, requiresReference: data.requiresReference, active: data.active }
  });
  await auditMethod("PAYMENT_METHOD_UPDATED", tenant, actorUserId, requestId, { paymentMethodId: method.id, active: method.active });
  return method;
}

export async function deactivatePaymentMethod(tenant: TenantContext, actorUserId: string, requestId: string, methodId: string) {
  await requirePermission(tenant, { module: "paymentMethods", action: PermissionAction.UPDATE, scope: PermissionScope.CLINIC });
  const method = await prisma.paymentMethod.findFirst({ where: { id: methodId, organizationId: tenant.organizationId, OR: [{ clinicId: tenant.clinicId }, { clinicId: null }] }, include: { _count: { select: { payments: true } } } });
  if (!method) throw new NotFoundError("Metodo de pago no encontrado");
  if (!method.active) return method;
  const updated = await prisma.paymentMethod.update({ where: { id: method.id }, data: { active: false } });
  await auditMethod("PAYMENT_METHOD_UPDATED", tenant, actorUserId, requestId, { paymentMethodId: updated.id, active: false, hasPayments: method._count.payments > 0 });
  return updated;
}

function auditMethod(action: AuditAction, tenant: TenantContext, actorUserId: string, requestId: string, metadata: Prisma.InputJsonObject) {
  return prisma.auditEvent.create({
    data: { action, actorUserId, organizationId: tenant.organizationId, clinicId: tenant.clinicId, requestId, module: "paymentMethods", metadata }
  });
}
