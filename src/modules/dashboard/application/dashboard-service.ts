import { AppointmentStatus, BudgetStatus, PermissionAction, PermissionScope, Prisma } from "@prisma/client";
import { prisma } from "@/shared/db/prisma";
import { getRolePermissionSet, hasPermission } from "@/shared/rbac/permissions";
import type { AuthenticatedSession } from "@/shared/auth/session";
import type { TenantContext } from "@/shared/tenant/tenant-context";
import { auditActionHuman, dayRange, minutesWaiting } from "@/modules/dashboard/domain/dashboard";

export type DashboardSection<T> = {
  status: "ready" | "no-permission" | "error";
  data: T;
};

export async function getDashboardData(tenant: TenantContext, session: AuthenticatedSession) {
  const { start, end } = dayRange();
  const permissions = await getRolePermissionSet(tenant.roleCode);
  const scheduleReadClinic = hasPermission(permissions, { module: "scheduling", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  const scheduleReadOwn = hasPermission(permissions, { module: "scheduling", action: PermissionAction.READ, scope: PermissionScope.OWN });
  const auditRead = hasPermission(permissions, { module: "audit", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  const clinicalRead = hasPermission(permissions, { module: "clinical", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  const budgetsRead = hasPermission(permissions, { module: "budgets", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  const paymentsRead = hasPermission(permissions, { module: "payments", action: PermissionAction.READ, scope: PermissionScope.CLINIC });
  const cashRead = hasPermission(permissions, { module: "cash", action: PermissionAction.READ, scope: PermissionScope.CLINIC });

  const canReadSchedule = scheduleReadClinic || scheduleReadOwn;
  const appointmentWhere: Prisma.AppointmentWhereInput = {
    organizationId: tenant.organizationId,
    clinicId: tenant.clinicId,
    startsAt: { gte: start, lt: end },
    ...(scheduleReadOwn && !scheduleReadClinic ? { professionalId: session.userId } : {})
  };

  const [appointments, audit, allergyAlerts, budgetStats, acceptedToday, paymentsToday, acceptedBudgets, cashSession] = await Promise.all([
    section(canReadSchedule, () =>
      prisma.appointment.findMany({
        where: appointmentWhere,
        include: { patient: true, professional: true },
        orderBy: { startsAt: "asc" },
        take: 80
      })
    ),
    section(auditRead, () =>
      prisma.auditEvent.findMany({
        where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId },
        include: { actorUser: true },
        orderBy: { createdAt: "desc" },
        take: 8
      })
    ),
    section(clinicalRead, () =>
      prisma.clinicalRecord.findMany({
        where: {
          organizationId: tenant.organizationId,
          clinicId: tenant.clinicId,
          allergies: { notIn: ["", "Sin alergias registradas."] }
        },
        include: { patient: true },
        orderBy: { updatedAt: "desc" },
        take: 5
      })
    ),
    section(budgetsRead, () =>
      prisma.budget.groupBy({
        by: ["status"],
        where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId },
        _count: { _all: true }
      })
    ),
    section(budgetsRead, () =>
      prisma.budget.count({
        where: {
          organizationId: tenant.organizationId,
          clinicId: tenant.clinicId,
          status: { in: [BudgetStatus.ACCEPTED, BudgetStatus.PARTIALLY_ACCEPTED] },
          acceptedAt: { gte: start, lt: end }
        }
      })
    ),
    section(paymentsRead, () =>
      prisma.payment.groupBy({
        by: ["currency"],
        where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, status: "COMPLETED", paidAt: { gte: start, lt: end } },
        _sum: { amount: true },
        _count: { _all: true }
      })
    ),
    section(paymentsRead, () =>
      prisma.budget.findMany({
        where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, status: { in: ["ACCEPTED", "PARTIALLY_ACCEPTED"] } },
        include: { items: true, payments: { where: { status: "COMPLETED" } } }
      })
    ),
    section(cashRead, () =>
      prisma.cashSession.findFirst({ where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, status: "OPEN" }, orderBy: { openedAt: "desc" } })
    )
  ]);

  const appointmentData = appointments.data;
  const waiting = appointmentData.filter((appointment) => appointment.status === AppointmentStatus.WAITING);
  const unconfirmed = appointmentData.filter((appointment) => appointment.status === AppointmentStatus.SCHEDULED);
  const cancelled = appointmentData.filter((appointment) => appointment.status === AppointmentStatus.CANCELLED);

  return {
    permissions: { canReadSchedule, auditRead, clinicalRead, budgetsRead, paymentsRead, cashRead },
    kpis: {
      patientsToday: appointmentData.length,
      confirmed: appointmentData.filter((appointment) => appointment.status === AppointmentStatus.CONFIRMED).length,
      waiting: waiting.length,
      pendingConfirmation: unconfirmed.length,
      inProgress: appointmentData.filter((appointment) => appointment.status === AppointmentStatus.IN_PROGRESS).length,
      completed: appointmentData.filter((appointment) => appointment.status === AppointmentStatus.COMPLETED).length,
      budgetsPending: countBudgetStatus(budgetStats.data, ["DRAFT", "SENT"]),
      budgetsAcceptedToday: acceptedToday.data,
      budgetsExpired: countBudgetStatus(budgetStats.data, ["EXPIRED"]),
      budgetsSent: countBudgetStatus(budgetStats.data, ["SENT"]),
      collectedToday: moneyGroupsLabel(paymentsToday.data.map((row) => ({ currency: row.currency, amount: Number(row._sum.amount ?? 0) }))),
      pendingBalance: moneyGroupsLabel(pendingBalancesByCurrency(acceptedBudgets.data)),
      paymentsToday: paymentsToday.data.reduce((sum, row) => sum + row._count._all, 0),
      cashStatus: cashSession.data ? "Abierta" : "Cerrada"
    },
    appointments,
    waitingPatients: {
      status: appointments.status,
      data: waiting.map((appointment) => ({
        id: appointment.id,
        patientId: appointment.patientId,
        patientName: `${appointment.patient.firstName} ${appointment.patient.lastName}`,
        arrivedAt: appointment.startsAt,
        waitingMinutes: minutesWaiting(appointment.startsAt)
      }))
    } satisfies DashboardSection<Array<{ id: string; patientId: string; patientName: string; arrivedAt: Date; waitingMinutes: number }>>,
    activity: {
      status: audit.status,
      data: audit.data.map((event) => ({
        id: event.id,
        text: `${event.actorUser?.name ?? "Sistema"} ${auditActionHuman[event.action]}`,
        createdAt: event.createdAt
      }))
    } satisfies DashboardSection<Array<{ id: string; text: string; createdAt: Date }>>,
    alerts: {
      status: canReadSchedule || clinicalRead ? "ready" : "no-permission",
      data: [
        ...allergyAlerts.data.map((record) => ({
          tone: "danger" as const,
          title: "Alergia registrada",
          description: `${record.patient.firstName} ${record.patient.lastName}: ${record.allergies}`
        })),
        ...unconfirmed.slice(0, 5).map((appointment) => ({
          tone: "warning" as const,
          title: "Cita sin confirmar",
          description: `${appointment.patient.firstName} ${appointment.patient.lastName} a las ${formatTime(appointment.startsAt)}`
        })),
        ...cancelled.slice(0, 5).map((appointment) => ({
          tone: "neutral" as const,
          title: "Cancelacion del dia",
          description: `${appointment.patient.firstName} ${appointment.patient.lastName} a las ${formatTime(appointment.startsAt)}`
        }))
      ]
    } satisfies DashboardSection<Array<{ tone: "neutral" | "warning" | "danger"; title: string; description: string }>>
  };
}

async function section<T>(allowed: boolean, loader: () => Promise<T>): Promise<DashboardSection<T>> {
  if (!allowed) return { status: "no-permission", data: [] as T };
  try {
    return { status: "ready", data: await loader() };
  } catch {
    return { status: "error", data: [] as T };
  }
}

function formatTime(date: Date) {
  return date.toLocaleTimeString("es-AR", { timeZone: "America/Buenos_Aires", hour: "2-digit", minute: "2-digit" });
}

function countBudgetStatus(rows: Array<{ status: BudgetStatus; _count: { _all: number } }>, statuses: BudgetStatus[]) {
  return rows.filter((row) => statuses.includes(row.status)).reduce((sum, row) => sum + row._count._all, 0);
}

function pendingBalancesByCurrency(budgets: Array<{ currency: string; status: BudgetStatus; total: unknown; items: Array<{ status: string; total: unknown }>; payments: Array<{ amount: unknown }> }>) {
  const totals = new Map<string, number>();
  for (const budget of budgets) {
    const acceptedTotal = budget.status === "PARTIALLY_ACCEPTED"
      ? budget.items.filter((item) => item.status === "ACCEPTED").reduce((sum, item) => sum + Number(item.total), 0)
      : Number(budget.total);
    const paid = budget.payments.reduce((sum, payment) => sum + Number(payment.amount), 0);
    const balance = Math.max(0, acceptedTotal - paid);
    totals.set(budget.currency, (totals.get(budget.currency) ?? 0) + balance);
  }
  return Array.from(totals.entries()).map(([currency, amount]) => ({ currency, amount }));
}

function moneyGroupsLabel(groups: Array<{ currency: string; amount: number }>) {
  if (!groups.length) return "$0";
  return groups.map((group) => group.amount.toLocaleString("es-AR", { style: "currency", currency: group.currency })).join(" / ");
}
