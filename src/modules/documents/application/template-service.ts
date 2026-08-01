import { AuditAction, PermissionAction, PermissionScope, Prisma } from "@prisma/client";
import { prisma } from "@/shared/db/prisma";
import { NotFoundError } from "@/shared/errors/app-error";
import { requirePermission } from "@/shared/rbac/permissions";
import type { TenantContext } from "@/shared/tenant/tenant-context";
import { extractTemplateVariables, missingCriticalVariables, renderTemplate, templateSchema, type TemplateInput } from "@/modules/documents/domain/document";

export async function listDocumentTemplates(tenant: TenantContext, includeInactive = false) {
  await requirePermission(tenant, { module: "documentTemplates", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  return prisma.documentTemplate.findMany({
    where: { organizationId: tenant.organizationId, OR: [{ clinicId: tenant.clinicId }, { clinicId: null }], ...(includeInactive ? {} : { active: true }) },
    include: { createdBy: true },
    orderBy: [{ active: "desc" }, { name: "asc" }]
  });
}

export async function getDocumentTemplate(tenant: TenantContext, templateId: string) {
  await requirePermission(tenant, { module: "documentTemplates", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  const template = await prisma.documentTemplate.findFirst({ where: { id: templateId, organizationId: tenant.organizationId, OR: [{ clinicId: tenant.clinicId }, { clinicId: null }] }, include: { createdBy: true } });
  if (!template) throw new NotFoundError("Plantilla no encontrada");
  return template;
}

export async function createDocumentTemplate(tenant: TenantContext, actorUserId: string, requestId: string, input: TemplateInput) {
  await requirePermission(tenant, { module: "documentTemplates", action: PermissionAction.CREATE, scope: PermissionScope.CLINIC });
  const data = templateSchema.parse(input);
  const template = await prisma.documentTemplate.create({
    data: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, name: data.name, category: data.category, description: data.description || null, content: data.content, variables: extractTemplateVariables(data.content), active: data.active, createdById: actorUserId }
  });
  await auditTemplate("TEMPLATE_CREATED", tenant, actorUserId, requestId, { templateId: template.id });
  return template;
}

export async function updateDocumentTemplate(tenant: TenantContext, actorUserId: string, requestId: string, templateId: string, input: TemplateInput) {
  await requirePermission(tenant, { module: "documentTemplates", action: PermissionAction.UPDATE, scope: PermissionScope.CLINIC });
  const current = await getDocumentTemplate(tenant, templateId);
  const data = templateSchema.parse(input);
  const template = await prisma.documentTemplate.update({
    where: { id: current.id },
    data: { name: data.name, category: data.category, description: data.description || null, content: data.content, variables: extractTemplateVariables(data.content), active: data.active }
  });
  await auditTemplate(data.active ? "TEMPLATE_UPDATED" : "TEMPLATE_DEACTIVATED", tenant, actorUserId, requestId, { templateId: template.id });
  return template;
}

export async function duplicateDocumentTemplate(tenant: TenantContext, actorUserId: string, requestId: string, templateId: string) {
  await requirePermission(tenant, { module: "documentTemplates", action: PermissionAction.CREATE, scope: PermissionScope.CLINIC });
  const current = await getDocumentTemplate(tenant, templateId);
  const template = await prisma.documentTemplate.create({
    data: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, name: `${current.name} copia`, category: current.category, description: current.description, content: current.content, variables: current.variables ?? [], active: false, createdById: actorUserId }
  });
  await auditTemplate("TEMPLATE_CREATED", tenant, actorUserId, requestId, { templateId: template.id, duplicatedFrom: current.id });
  return template;
}

export async function deactivateDocumentTemplate(tenant: TenantContext, actorUserId: string, requestId: string, templateId: string) {
  await requirePermission(tenant, { module: "documentTemplates", action: PermissionAction.UPDATE, scope: PermissionScope.CLINIC });
  const current = await getDocumentTemplate(tenant, templateId);
  const template = await prisma.documentTemplate.update({ where: { id: current.id }, data: { active: false } });
  await auditTemplate("TEMPLATE_DEACTIVATED", tenant, actorUserId, requestId, { templateId: template.id });
  return template;
}

export function renderDocumentTemplate(content: string, variables: Record<string, string | undefined>) {
  return { content: renderTemplate(content, variables), missing: missingCriticalVariables(content, variables) };
}

function auditTemplate(action: AuditAction, tenant: TenantContext, actorUserId: string, requestId: string, metadata: Prisma.InputJsonObject) {
  return prisma.auditEvent.create({ data: { action, actorUserId, organizationId: tenant.organizationId, clinicId: tenant.clinicId, requestId, module: "documentTemplates", metadata } });
}
