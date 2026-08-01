import { AppointmentStatus, PermissionAction, PermissionScope } from "@prisma/client";
import { prisma } from "@/shared/db/prisma";
import type { AuthenticatedSession } from "@/shared/auth/session";
import { NotFoundError } from "@/shared/errors/app-error";
import { getRolePermissionSet, hasPermission, requirePermission } from "@/shared/rbac/permissions";
import type { TenantContext } from "@/shared/tenant/tenant-context";
import { auditActionHuman } from "@/modules/dashboard/domain/dashboard";

export async function getPatientWorkspaceData(tenant: TenantContext, session: AuthenticatedSession, patientId: string) {
  await requirePermission(tenant, { module: "patients", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  const patient = await prisma.patient.findFirst({
    where: { id: patientId, organizationId: tenant.organizationId, clinicId: tenant.clinicId },
    include: { clinic: true }
  });
  if (!patient) throw new NotFoundError("Paciente no encontrado en el tenant activo");

  const permissions = await getRolePermissionSet(tenant.roleCode);
  const canReadClinical = hasPermission(permissions, { module: "clinical", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  const canCreateClinical = hasPermission(permissions, { module: "clinical", action: PermissionAction.CREATE, scope: PermissionScope.CLINIC });
  const canReadOdontogram = hasPermission(permissions, { module: "odontogram", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  const canUpdateOdontogram = hasPermission(permissions, { module: "odontogram", action: PermissionAction.UPDATE, scope: PermissionScope.CLINIC });
  const canReadSchedule = hasPermission(permissions, { module: "scheduling", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  const canManageSchedule = hasPermission(permissions, { module: "scheduling", action: PermissionAction.CREATE, scope: PermissionScope.CLINIC });
  const canReadBudgets = hasPermission(permissions, { module: "budgets", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  const canCreateBudgets = hasPermission(permissions, { module: "budgets", action: PermissionAction.CREATE, scope: PermissionScope.CLINIC });
  const canReadPayments = hasPermission(permissions, { module: "payments", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  const canCreatePayments = hasPermission(permissions, { module: "payments", action: PermissionAction.CREATE, scope: PermissionScope.CLINIC });
  const canReadDocuments = hasPermission(permissions, { module: "documents", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  const canCreateDocuments = hasPermission(permissions, { module: "documents", action: PermissionAction.CREATE, scope: PermissionScope.CLINIC });

  const now = new Date();
  const [appointments, clinicalRecord, odontogramEntries, auditEvents] = await Promise.all([
    canReadSchedule
      ? prisma.appointment.findMany({
          where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, patientId },
          include: { professional: true, clinic: true },
          orderBy: { startsAt: "asc" },
          take: 20
        })
      : Promise.resolve([]),
    canReadClinical
      ? prisma.clinicalRecord.findFirst({
          where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, patientId },
          include: {
            notes: { include: { authorUser: true }, orderBy: { createdAt: "desc" }, take: 6 },
            attachments: { orderBy: { createdAt: "desc" }, take: 6 },
            versions: { include: { changedByUser: true }, orderBy: { createdAt: "desc" }, take: 6 }
          }
        })
      : Promise.resolve(null),
    canReadOdontogram
      ? prisma.odontogramEntry.findMany({
          where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, patientId, voidedAt: null },
          include: { professional: true },
          orderBy: { updatedAt: "desc" },
          take: 50
        })
      : Promise.resolve([]),
    prisma.auditEvent.findMany({
      where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, metadata: { path: ["patientId"], equals: patientId } },
      include: { actorUser: true },
      orderBy: { createdAt: "desc" },
      take: 12
    })
  ]);

  const patientAuditEvents = auditEvents
    .map((event) => ({
      id: event.id,
      createdAt: event.createdAt,
      user: event.actorUser?.name ?? "Sistema",
      description: auditActionHuman[event.action],
      href: event.module === "clinical" ? `/patients/${patientId}/clinical` : event.module === "odontogram" ? `/patients/${patientId}/odontogram` : event.module === "budgets" ? `/patients/${patientId}/budgets` : event.module === "payments" ? `/patients/${patientId}/payments` : event.module === "documents" ? `/patients/${patientId}/documents` : undefined
    }));

  const upcomingAppointment = appointments.find((appointment) => appointment.startsAt >= now && appointment.status !== AppointmentStatus.CANCELLED);
  const lastAppointment = [...appointments].reverse().find((appointment) => appointment.startsAt < now || appointment.status === AppointmentStatus.ATTENDED);
  const waitingAppointment = appointments.find((appointment) => appointment.status === AppointmentStatus.WAITING);

  return {
    patient,
    permissions: {
      canUpdatePatient: hasPermission(permissions, { module: "patients", action: PermissionAction.UPDATE, scope: PermissionScope.CLINIC }),
      canDeletePatient: hasPermission(permissions, { module: "patients", action: PermissionAction.DELETE, scope: PermissionScope.CLINIC }),
      canManagePortal: hasPermission(permissions, { module: "patientPortal", action: PermissionAction.MANAGE, scope: PermissionScope.CLINIC }),
      canReadClinical,
      canCreateClinical,
      canReadOdontogram,
      canUpdateOdontogram,
      canReadSchedule,
      canManageSchedule,
      canReadBudgets,
      canCreateBudgets,
      canReadPayments,
      canCreatePayments,
      canReadDocuments,
      canCreateDocuments
    },
    appointments,
    upcomingAppointment,
    lastAppointment,
    waitingAppointment,
    clinicalRecord,
    odontogramEntries,
    activity: patientAuditEvents,
    alerts: clinicalRecord?.allergies && clinicalRecord.allergies !== "Sin alergias registradas."
      ? [{ title: "Alergia registrada", description: clinicalRecord.allergies, tone: "danger" as const }]
      : []
  };
}
