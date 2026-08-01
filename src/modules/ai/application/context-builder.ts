import type { AICapabilityKey } from "@prisma/client";
import { prisma } from "@/shared/db/prisma";
import { AccessDeniedError, NotFoundError } from "@/shared/errors/app-error";
import { requirePermission } from "@/shared/rbac/permissions";
import type { TenantContext } from "@/shared/tenant/tenant-context";
import type { AIContextPayload, AIUserContext } from "@/modules/ai/domain/contracts";

type ContextInput = {
  capability: AICapabilityKey;
  tenant: TenantContext;
  user: AIUserContext;
  resourceIds?: { patientId?: string; treatmentPlanId?: string; documentId?: string };
  humanInput?: Record<string, string>;
};

export async function buildAIContext(input: ContextInput): Promise<AIContextPayload> {
  if (input.capability === "CLINICAL_SUMMARY") return buildClinicalSummaryContext(input);
  if (input.capability === "EVOLUTION_DRAFT") return buildEvolutionDraftContext(input);
  if (input.capability === "TREATMENT_EXPLANATION") return buildTreatmentExplanationContext(input);
  if (input.capability === "DAILY_OPERATIONAL_SUMMARY") return buildDailyOperationalSummaryContext(input);
  if (input.capability === "DOCUMENT_DRAFT") return buildDocumentDraftContext(input);
  throw new AccessDeniedError("Capacidad IA sin context builder configurado");
}

export async function buildClinicalSummaryContext(input: ContextInput): Promise<AIContextPayload> {
  await requirePermission(input.tenant, { module: "clinical", action: "READ", scope: "CLINIC" });
  const patient = await getActivePatient(input.tenant, input.resourceIds?.patientId);
  const record = await prisma.clinicalRecord.findFirst({
    where: { patientId: patient.id, organizationId: input.tenant.organizationId, clinicId: input.tenant.clinicId },
    include: { notes: { include: { authorUser: true }, orderBy: { createdAt: "desc" }, take: 6 } }
  });
  return {
    reference: { patientId: patient.id },
    summary: {
      clinicalRecord: record ? "available" : "empty",
      patientStatus: patient.status,
      medicalHistory: record?.medicalHistory ?? "",
      allergies: record?.allergies ?? "",
      currentMedication: record?.currentMedication ?? "",
      systemicDiseases: record?.systemicDiseases ?? "",
      relevantHabits: record?.relevantHabits ?? "",
      recentEvolutionCount: record?.notes.length ?? 0,
      recentEvolutions: record?.notes.map((note) => `${note.createdAt.toISOString().slice(0, 10)} ${note.authorUser.name}: ${note.note.slice(0, 260)}`).join("\n") ?? "",
      sourceDateRange: record?.updatedAt.toISOString() ?? null
    }
  };
}

export async function buildEvolutionDraftContext(input: ContextInput): Promise<AIContextPayload> {
  await requirePermission(input.tenant, { module: "clinical", action: "CREATE", scope: "CLINIC" });
  const patient = await getActivePatient(input.tenant, input.resourceIds?.patientId);
  if (!input.humanInput?.professionalNotes?.trim()) throw new AccessDeniedError("El borrador requiere notas humanas del profesional");
  const record = await prisma.clinicalRecord.findFirst({
    where: { patientId: patient.id, organizationId: input.tenant.organizationId, clinicId: input.tenant.clinicId },
    select: { allergies: true, medicalHistory: true, currentMedication: true, systemicDiseases: true }
  });
  const appointment = await prisma.appointment.findFirst({
    where: { patientId: patient.id, organizationId: input.tenant.organizationId, clinicId: input.tenant.clinicId, status: { in: ["IN_PROGRESS", "WAITING", "CONFIRMED", "SCHEDULED"] } },
    orderBy: { startsAt: "desc" },
    select: { id: true, startsAt: true, reason: true, status: true }
  });
  return {
    reference: { patientId: patient.id },
    summary: {
      recentClinicalNotes: input.humanInput.professionalNotes,
      professionalNotes: input.humanInput.professionalNotes,
      visitReason: input.humanInput.visitReason ?? appointment?.reason ?? "",
      desiredRecord: input.humanInput.desiredRecord ?? "",
      allergies: record?.allergies ?? "",
      currentMedication: record?.currentMedication ?? "",
      relevantHistoryAvailable: Boolean(record?.medicalHistory || record?.systemicDiseases),
      appointmentStatus: appointment?.status ?? null,
      appointmentDate: appointment?.startsAt.toISOString() ?? null
    }
  };
}

export async function buildTreatmentExplanationContext(input: ContextInput): Promise<AIContextPayload> {
  await requirePermission(input.tenant, { module: "treatments", action: "READ", scope: "CLINIC" });
  const patient = await getActivePatient(input.tenant, input.resourceIds?.patientId);
  if (!input.resourceIds?.treatmentPlanId) throw new AccessDeniedError("La capacidad requiere un plan de tratamiento");
  const plan = await prisma.treatmentPlan.findFirst({
    where: { id: input.resourceIds.treatmentPlanId, patientId: patient.id, organizationId: input.tenant.organizationId, clinicId: input.tenant.clinicId },
    include: {
      procedures: { orderBy: { createdAt: "asc" } },
      budgets: { where: { status: { in: ["SENT", "ACCEPTED", "PARTIALLY_ACCEPTED"] } }, select: { budgetNumber: true, version: true, status: true, total: true, currency: true }, take: 1 }
    }
  });
  if (!plan) throw new NotFoundError("Plan no encontrado para contexto IA");
  return {
    reference: { patientId: patient.id, treatmentPlanId: plan.id },
    summary: {
      planName: plan.name,
      planStatus: plan.status,
      description: plan.description ?? "",
      procedures: plan.procedures.map((procedure) => `${procedure.name}${procedure.toothNumber ? ` pieza ${procedure.toothNumber}` : ""}${procedure.surface ? ` cara ${procedure.surface}` : ""}`).join("; "),
      procedureCount: plan.procedures.length,
      budgetReference: plan.budgets[0] ? `${plan.budgets[0].budgetNumber} V${plan.budgets[0].version} ${plan.budgets[0].status}` : "sin presupuesto seleccionado"
    }
  };
}

export async function buildDailyOperationalSummaryContext(input: ContextInput): Promise<AIContextPayload> {
  await requirePermission(input.tenant, { module: "dashboard", action: "READ", scope: "CLINIC" });
  const from = new Date();
  from.setHours(0, 0, 0, 0);
  const to = new Date(from);
  to.setDate(to.getDate() + 1);
  const [appointments, newPatients, pendingBudgets, openCash, pendingConsents, visibleDocs] = await Promise.all([
    prisma.appointment.groupBy({ by: ["status"], where: { organizationId: input.tenant.organizationId, clinicId: input.tenant.clinicId, startsAt: { gte: from, lt: to } }, _count: { _all: true } }),
    prisma.patient.count({ where: { organizationId: input.tenant.organizationId, clinicId: input.tenant.clinicId, createdAt: { gte: from, lt: to } } }),
    prisma.budget.count({ where: { organizationId: input.tenant.organizationId, clinicId: input.tenant.clinicId, status: { in: ["DRAFT", "SENT"] } } }),
    prisma.cashSession.count({ where: { organizationId: input.tenant.organizationId, clinicId: input.tenant.clinicId, status: "OPEN" } }),
    prisma.informedConsent.count({ where: { organizationId: input.tenant.organizationId, clinicId: input.tenant.clinicId, status: "PENDING" } }),
    prisma.clinicalDocument.count({ where: { organizationId: input.tenant.organizationId, clinicId: input.tenant.clinicId, visibility: "PATIENT_VISIBLE" } })
  ]);
  return {
    reference: { dashboardDate: from.toISOString().slice(0, 10) },
    summary: {
      appointmentStatusCounts: JSON.stringify(appointments.map((row) => ({ status: row.status, count: row._count._all }))),
      newPatients,
      pendingBudgets,
      cashOpen: openCash > 0,
      pendingConsents,
      visibleDocuments: visibleDocs
    }
  };
}

export async function buildDocumentDraftContext(input: ContextInput): Promise<AIContextPayload> {
  await requirePermission(input.tenant, { module: "documents", action: "CREATE", scope: "CLINIC" });
  const patient = await getActivePatient(input.tenant, input.resourceIds?.patientId);
  return {
    reference: { patientId: patient.id, documentId: input.resourceIds?.documentId },
    summary: {
      documentPurpose: input.humanInput?.draftGoal ?? "mejorar claridad",
      templateContent: input.humanInput?.templateContent ?? "",
      allowedVariables: input.humanInput?.allowedVariables ?? "",
      documentCategory: input.humanInput?.documentCategory ?? "OTHER",
      requestedTone: input.humanInput?.tone ?? "claro y profesional",
      draftGoal: input.humanInput?.draftGoal ?? "mejorar claridad",
      patientStatus: patient.status
    }
  };
}

async function getActivePatient(tenant: TenantContext, patientId?: string) {
  if (!patientId) throw new AccessDeniedError("La capacidad requiere un paciente verificado");
  const patient = await prisma.patient.findFirst({
    where: { id: patientId, organizationId: tenant.organizationId, clinicId: tenant.clinicId, status: "ACTIVE" },
    select: { id: true, status: true }
  });
  if (!patient) throw new NotFoundError("Paciente no encontrado para contexto IA");
  return patient;
}
