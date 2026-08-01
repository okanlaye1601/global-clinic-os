import { AppointmentStatus, PermissionAction, PermissionScope } from "@prisma/client";
import { prisma } from "@/shared/db/prisma";
import { canAccess } from "@/shared/rbac/permissions";
import type { AuthenticatedSession } from "@/shared/auth/session";
import type { TenantContext } from "@/shared/tenant/tenant-context";
import { agendaTimelineActionLabels } from "@/modules/scheduling/domain/smart-agenda";
import { listAppointments } from "@/modules/scheduling/application/appointment-service";
import { getSchedulingOptions } from "@/modules/scheduling/application/scheduling-options-service";

export type SmartAgendaFilters = {
  view?: "day" | "week" | "month";
  from?: string;
  professionalId?: string;
  patientId?: string;
  status?: AppointmentStatus;
  selected?: string;
  finish?: string;
};

export async function getSmartAgendaData(tenant: TenantContext, session: AuthenticatedSession, filters: SmartAgendaFilters) {
  const view = filters.view ?? "day";
  const [appointments, options, canCreate, canUpdate] = await Promise.all([
    listAppointments(tenant, session, {
      view,
      from: filters.from,
      professionalId: filters.professionalId,
      patientId: filters.patientId,
      status: filters.status
    }),
    getSchedulingOptions(tenant),
    canAccess(tenant.roleCode, { module: "scheduling", action: PermissionAction.CREATE, scope: PermissionScope.CLINIC }),
    canAccess(tenant.roleCode, { module: "scheduling", action: PermissionAction.UPDATE, scope: PermissionScope.CLINIC })
  ]);

  const selectedAppointment = filters.selected
    ? await prisma.appointment.findFirst({
        where: { id: filters.selected, organizationId: tenant.organizationId, clinicId: tenant.clinicId },
        include: {
          patient: { include: { clinicalRecord: true } },
          professional: true,
          clinic: true
        }
      })
    : null;

  const nextAppointment = selectedAppointment
    ? await prisma.appointment.findFirst({
        where: {
          organizationId: tenant.organizationId,
          clinicId: tenant.clinicId,
          patientId: selectedAppointment.patientId,
          startsAt: { gt: selectedAppointment.startsAt },
          status: { not: "CANCELLED" }
        },
        include: { professional: true },
        orderBy: { startsAt: "asc" }
      })
    : null;

  const timeline = await prisma.auditEvent.findMany({
    where: {
      organizationId: tenant.organizationId,
      clinicId: tenant.clinicId,
      action: { in: Object.keys(agendaTimelineActionLabels) as Array<keyof typeof agendaTimelineActionLabels> }
    },
    include: { actorUser: true },
    orderBy: { createdAt: "desc" },
    take: 20
  });

  return {
    view,
    filters,
    appointments,
    options,
    selectedAppointment,
    nextAppointment,
    canCreate,
    canUpdate,
    waitingCount: appointments.filter((appointment) => appointment.status === "WAITING").length,
    confirmedCount: appointments.filter((appointment) => appointment.status === "CONFIRMED").length,
    pendingCount: appointments.filter((appointment) => appointment.status === "SCHEDULED").length,
    timeline: timeline.map((event) => ({
      id: event.id,
      time: event.createdAt,
      label: agendaTimelineActionLabels[event.action] ?? "Actividad",
      actor: event.actorUser?.name ?? "Sistema"
    }))
  };
}
