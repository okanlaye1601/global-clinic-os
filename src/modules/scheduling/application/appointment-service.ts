import { AppointmentStatus, PermissionAction, PermissionScope, Prisma } from "@prisma/client";
import { prisma } from "@/shared/db/prisma";
import { AccessDeniedError, AppError, NotFoundError } from "@/shared/errors/app-error";
import { requirePermission } from "@/shared/rbac/permissions";
import type { AuthenticatedSession } from "@/shared/auth/session";
import type { PatientPortalSession } from "@/shared/auth/patient-session";
import { type TenantContext } from "@/shared/tenant/tenant-context";
import { appendAuditEvent } from "@/modules/audit/application/audit-service";
import { appointmentInputSchema, appointmentStatusSchema, assertAppointmentTransition, calculateEndsAt, type AppointmentInput } from "@/modules/scheduling/domain/appointment";

export class AppointmentConflictError extends AppError {
  constructor() {
    super("El profesional ya tiene una cita en ese horario", 409, "APPOINTMENT_CONFLICT");
  }
}

type AppointmentFilters = {
  from?: string;
  to?: string;
  professionalId?: string;
  clinicId?: string;
  patientId?: string;
  status?: AppointmentStatus;
  view?: "day" | "week" | "month";
};

function viewRange(filters: AppointmentFilters) {
  const base = filters.from ? new Date(filters.from) : new Date();
  const from = new Date(base);
  from.setHours(0, 0, 0, 0);
  const to = filters.to ? new Date(filters.to) : new Date(from);

  if (!filters.to) {
    if (filters.view === "month") to.setDate(to.getDate() + 31);
    else if (filters.view === "week") to.setDate(to.getDate() + 7);
    else to.setDate(to.getDate() + 1);
  }

  return { from, to };
}

export async function listAppointments(tenant: TenantContext, session: AuthenticatedSession, filters: AppointmentFilters = {}) {
  const professionalOwnScope = await canUseOwnProfessionalScope(tenant, session, filters.professionalId);
  if (professionalOwnScope) {
    await requirePermission(tenant, { module: "scheduling", action: PermissionAction.READ, scope: PermissionScope.OWN });
  } else {
    await requirePermission(tenant, { module: "scheduling", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  }

  const range = viewRange(filters);
  const where: Prisma.AppointmentWhereInput = {
    organizationId: tenant.organizationId,
    clinicId: filters.clinicId ?? tenant.clinicId,
    startsAt: { gte: range.from, lt: range.to },
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.patientId ? { patientId: filters.patientId } : {}),
    ...(filters.professionalId ? { professionalId: filters.professionalId } : {})
  };

  if (professionalOwnScope) where.professionalId = session.userId;
  if (where.clinicId !== tenant.clinicId) throw new AccessDeniedError("La sucursal solicitada no es el tenant activo");

  return prisma.appointment.findMany({
    where,
    include: { patient: true, professional: true, clinic: true },
    orderBy: { startsAt: "asc" },
    take: 200
  });
}

export async function getAppointmentById(tenant: TenantContext, session: AuthenticatedSession, appointmentId: string) {
  const appointment = await prisma.appointment.findFirst({
    where: { id: appointmentId, organizationId: tenant.organizationId, clinicId: tenant.clinicId },
    include: { patient: true, professional: true, clinic: true }
  });
  if (!appointment) throw new NotFoundError("Cita no encontrada");
  if (appointment.professionalId === session.userId) {
    await requirePermission(tenant, { module: "scheduling", action: PermissionAction.READ, scope: PermissionScope.OWN });
  } else {
    await requirePermission(tenant, { module: "scheduling", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  }
  return appointment;
}

export async function createAppointment(tenant: TenantContext, actorUserId: string, requestId: string, input: AppointmentInput) {
  await requirePermission(tenant, { module: "scheduling", action: PermissionAction.CREATE, scope: PermissionScope.CLINIC });
  const data = appointmentInputSchema.parse(input);
  const endsAt = calculateEndsAt(data.startsAt, data.durationMinutes);
  await validateAppointmentReferences(tenant, data.patientId, data.professionalId, data.clinicId);
  await ensureNoProfessionalConflict(tenant, data.professionalId, data.startsAt, endsAt);

  const appointment = await prisma.appointment.create({
    data: {
      organizationId: tenant.organizationId,
      clinicId: tenant.clinicId,
      patientId: data.patientId,
      professionalId: data.professionalId,
      startsAt: data.startsAt,
      endsAt,
      durationMinutes: data.durationMinutes,
      reason: data.reason.trim(),
      administrativeNotes: data.administrativeNotes || null,
      status: data.status
    }
  });

  await auditAppointment("APPOINTMENT_CREATED", tenant, actorUserId, requestId, appointment.id);
  return appointment;
}

export async function updateAppointment(tenant: TenantContext, actorUserId: string, requestId: string, appointmentId: string, input: AppointmentInput) {
  await requirePermission(tenant, { module: "scheduling", action: PermissionAction.UPDATE, scope: PermissionScope.CLINIC });
  const current = await getAppointmentRecord(tenant, appointmentId);
  const data = appointmentInputSchema.parse(input);
  const endsAt = calculateEndsAt(data.startsAt, data.durationMinutes);
  await validateAppointmentReferences(tenant, data.patientId, data.professionalId, data.clinicId);
  await ensureNoProfessionalConflict(tenant, data.professionalId, data.startsAt, endsAt, appointmentId);

  const appointment = await prisma.appointment.update({
    where: { id: appointmentId },
    data: {
      patientId: data.patientId,
      professionalId: data.professionalId,
      startsAt: data.startsAt,
      endsAt,
      durationMinutes: data.durationMinutes,
      reason: data.reason.trim(),
      administrativeNotes: data.administrativeNotes || null,
      status: data.status
    }
  });

  const wasRescheduled =
    current.startsAt.getTime() !== data.startsAt.getTime() ||
    current.durationMinutes !== data.durationMinutes ||
    current.professionalId !== data.professionalId;

  await auditAppointment(wasRescheduled ? "APPOINTMENT_RESCHEDULED" : "APPOINTMENT_UPDATED", tenant, actorUserId, requestId, appointment.id);
  return appointment;
}

export async function rescheduleAppointment(tenant: TenantContext, actorUserId: string, requestId: string, appointmentId: string, startsAt: Date, durationMinutes: number) {
  await requirePermission(tenant, { module: "scheduling", action: PermissionAction.UPDATE, scope: PermissionScope.CLINIC });
  const current = await getAppointmentRecord(tenant, appointmentId);
  const endsAt = calculateEndsAt(startsAt, durationMinutes);
  await ensureNoProfessionalConflict(tenant, current.professionalId, startsAt, endsAt, appointmentId);
  const appointment = await prisma.appointment.update({ where: { id: appointmentId }, data: { startsAt, endsAt, durationMinutes } });
  await auditAppointment("APPOINTMENT_RESCHEDULED", tenant, actorUserId, requestId, appointment.id);
  return appointment;
}

export async function cancelAppointment(tenant: TenantContext, actorUserId: string, requestId: string, appointmentId: string) {
  await requirePermission(tenant, { module: "scheduling", action: PermissionAction.UPDATE, scope: PermissionScope.CLINIC });
  const current = await getAppointmentRecord(tenant, appointmentId);
  assertAppointmentTransition(current.status, "CANCELLED");
  const appointment = await prisma.appointment.update({
    where: { id: current.id },
    data: { status: "CANCELLED" }
  });
  await auditAppointment("APPOINTMENT_CANCELLED", tenant, actorUserId, requestId, appointment.id);
  return appointment;
}

export async function changeAppointmentStatus(tenant: TenantContext, session: AuthenticatedSession, requestId: string, appointmentId: string, status: AppointmentStatus) {
  const parsed = appointmentStatusSchema.parse({ status });
  const current = await getAppointmentRecord(tenant, appointmentId);
  assertAppointmentTransition(current.status, parsed.status);
  if (current.professionalId === session.userId) {
    await requirePermission(tenant, { module: "scheduling", action: PermissionAction.UPDATE, scope: PermissionScope.OWN });
  } else {
    await requirePermission(tenant, { module: "scheduling", action: PermissionAction.UPDATE, scope: PermissionScope.CLINIC });
  }
  const appointment = await prisma.appointment.update({ where: { id: current.id }, data: { status: parsed.status } });
  await auditAppointment("APPOINTMENT_STATUS_CHANGED", tenant, session.userId, requestId, appointment.id, { status: parsed.status });
  return appointment;
}

export async function markAppointmentArrival(tenant: TenantContext, session: AuthenticatedSession, requestId: string, appointmentId: string) {
  return transitionAppointmentWithTimestamp(tenant, session, requestId, appointmentId, "WAITING", "arrivedAt", "APPOINTMENT_ARRIVED");
}

export async function startAppointmentConsultation(tenant: TenantContext, session: AuthenticatedSession, requestId: string, appointmentId: string) {
  return transitionAppointmentWithTimestamp(tenant, session, requestId, appointmentId, "IN_PROGRESS", "startedAt", "APPOINTMENT_STARTED");
}

export async function completeAppointmentConsultation(tenant: TenantContext, session: AuthenticatedSession, requestId: string, appointmentId: string) {
  return transitionAppointmentWithTimestamp(tenant, session, requestId, appointmentId, "COMPLETED", "completedAt", "APPOINTMENT_COMPLETED");
}

export async function markAppointmentNoShow(tenant: TenantContext, session: AuthenticatedSession, requestId: string, appointmentId: string) {
  return transitionAppointmentWithTimestamp(tenant, session, requestId, appointmentId, "NO_SHOW", null, "APPOINTMENT_STATUS_CHANGED");
}

export async function listPatientPortalAppointments(session: PatientPortalSession) {
  return prisma.appointment.findMany({
    where: {
      organizationId: session.organizationId,
      clinicId: session.clinicId,
      patientId: session.patientId
    },
    include: { professional: true, clinic: true },
    orderBy: { startsAt: "asc" },
    take: 100
  });
}

async function canUseOwnProfessionalScope(tenant: TenantContext, session: AuthenticatedSession, professionalId?: string) {
  return tenant.roleCode === "PROFESSIONAL" && (!professionalId || professionalId === session.userId);
}

async function getAppointmentRecord(tenant: TenantContext, appointmentId: string) {
  const appointment = await prisma.appointment.findFirst({
    where: { id: appointmentId, organizationId: tenant.organizationId, clinicId: tenant.clinicId }
  });
  if (!appointment) throw new NotFoundError("Cita no encontrada");
  return appointment;
}

async function validateAppointmentReferences(tenant: TenantContext, patientId: string, professionalId: string, clinicId: string) {
  if (clinicId !== tenant.clinicId) throw new AccessDeniedError("La cita debe pertenecer a la sucursal activa");
  const [patient, professionalMembership] = await Promise.all([
    prisma.patient.findFirst({ where: { id: patientId, organizationId: tenant.organizationId, clinicId: tenant.clinicId, status: "ACTIVE" } }),
    prisma.membership.findFirst({ where: { userId: professionalId, organizationId: tenant.organizationId, clinicId: tenant.clinicId, status: "ACTIVE", role: { code: "PROFESSIONAL" } } })
  ]);
  if (!patient) throw new AccessDeniedError("Paciente fuera del tenant activo o inactivo");
  if (!professionalMembership) throw new AccessDeniedError("Profesional fuera del tenant activo");
}

async function ensureNoProfessionalConflict(tenant: TenantContext, professionalId: string, startsAt: Date, endsAt: Date, excludeAppointmentId?: string) {
  const conflict = await prisma.appointment.findFirst({
    where: {
      organizationId: tenant.organizationId,
      clinicId: tenant.clinicId,
      professionalId,
      status: { not: "CANCELLED" },
      ...(excludeAppointmentId ? { id: { not: excludeAppointmentId } } : {}),
      startsAt: { lt: endsAt },
      endsAt: { gt: startsAt }
    }
  });
  if (conflict) throw new AppointmentConflictError();
}

async function auditAppointment(action: "APPOINTMENT_CREATED" | "APPOINTMENT_UPDATED" | "APPOINTMENT_RESCHEDULED" | "APPOINTMENT_CANCELLED" | "APPOINTMENT_STATUS_CHANGED", tenant: TenantContext, actorUserId: string, requestId: string, appointmentId: string, metadata: Record<string, string> = {}) {
  await appendAuditEvent({
    action,
    actorUserId,
    organizationId: tenant.organizationId,
    clinicId: tenant.clinicId,
    requestId,
    module: "scheduling",
    metadata: { appointmentId, ...metadata }
  });
}

async function transitionAppointmentWithTimestamp(
  tenant: TenantContext,
  session: AuthenticatedSession,
  requestId: string,
  appointmentId: string,
  status: AppointmentStatus,
  timestampField: "arrivedAt" | "startedAt" | "completedAt" | null,
  auditAction: "APPOINTMENT_ARRIVED" | "APPOINTMENT_STARTED" | "APPOINTMENT_COMPLETED" | "APPOINTMENT_STATUS_CHANGED"
) {
  const current = await getAppointmentRecord(tenant, appointmentId);
  assertAppointmentTransition(current.status, status);
  if (current.professionalId === session.userId) {
    await requirePermission(tenant, { module: "scheduling", action: PermissionAction.UPDATE, scope: PermissionScope.OWN });
  } else {
    await requirePermission(tenant, { module: "scheduling", action: PermissionAction.UPDATE, scope: PermissionScope.CLINIC });
  }
  const now = new Date();
  const appointment = await prisma.appointment.update({
    where: { id: current.id },
    data: {
      status,
      ...(timestampField ? { [timestampField]: now } : {})
    }
  });
  await appendAuditEvent({
    action: auditAction,
    actorUserId: session.userId,
    organizationId: tenant.organizationId,
    clinicId: tenant.clinicId,
    requestId,
    module: "scheduling",
    metadata: { appointmentId: appointment.id, patientId: appointment.patientId, status }
  });
  return appointment;
}
