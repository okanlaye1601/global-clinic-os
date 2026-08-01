export type PortalAppointmentLike = {
  startsAt: Date;
  status: string;
};

export type PortalBudgetLike = {
  status: string;
  total: unknown;
  currency: string;
  items: Array<{ status: string; total: unknown }>;
  payments: Array<{ status: string; amount: unknown }>;
};

export type PortalProcedureLike = {
  status: string;
};

export type PortalTreatmentPlanLike = {
  procedures: PortalProcedureLike[];
};

export type PortalDocumentLike = {
  updatedAt: Date;
  informedConsent?: { status: string } | null;
};

export type PortalPaymentLike = {
  status: string;
  amount: unknown;
  paidAt: Date;
};

export function splitPortalAppointments<TAppointment extends PortalAppointmentLike>(appointments: TAppointment[], now = new Date()) {
  const upcoming = appointments.filter((appointment) => appointment.startsAt >= now && appointment.status !== "CANCELLED");
  const history = appointments.filter((appointment) => appointment.startsAt < now || appointment.status === "CANCELLED");
  return { upcoming, history, nextAppointment: upcoming[0] ?? null };
}

export function acceptedBudgetTotal(budget: PortalBudgetLike) {
  if (budget.status === "PARTIALLY_ACCEPTED") {
    return budget.items
      .filter((item) => item.status === "ACCEPTED")
      .reduce((sum, item) => sum + Number(item.total), 0);
  }
  return Number(budget.total);
}

export function calculatePortalBalance(budgets: PortalBudgetLike[]) {
  return budgets
    .filter((budget) => ["ACCEPTED", "PARTIALLY_ACCEPTED"].includes(budget.status))
    .reduce((sum, budget) => {
      const accepted = acceptedBudgetTotal(budget);
      const paid = budget.payments
        .filter((payment) => payment.status === "COMPLETED")
        .reduce((paymentSum, payment) => paymentSum + Number(payment.amount), 0);
      return sum + Math.max(0, accepted - paid);
    }, 0);
}

export function treatmentProgress(plan: PortalTreatmentPlanLike) {
  const total = plan.procedures.length;
  if (!total) return 0;
  const completed = plan.procedures.filter((procedure) => procedure.status === "COMPLETED").length;
  return Math.round((completed / total) * 100);
}

export function averageTreatmentProgress(plans: PortalTreatmentPlanLike[]) {
  if (!plans.length) return 0;
  const total = plans.reduce((sum, plan) => sum + treatmentProgress(plan), 0);
  return Math.round(total / plans.length);
}

export function buildPortalNotifications(input: {
  nextAppointment?: PortalAppointmentLike | null;
  documents: PortalDocumentLike[];
  budgets: PortalBudgetLike[];
  payments: PortalPaymentLike[];
}) {
  const notifications: Array<{ title: string; detail: string; tone: "info" | "success" | "warning" }> = [];
  if (input.nextAppointment) notifications.push({ title: "Proxima cita", detail: "Tienes una cita programada en tu agenda.", tone: "info" });
  if (input.documents[0]) notifications.push({ title: "Documento nuevo", detail: "Hay documentos disponibles para revisar.", tone: "success" });
  if (input.budgets.some((budget) => budget.status === "SENT")) notifications.push({ title: "Presupuesto pendiente", detail: "Tienes un presupuesto enviado por la clinica.", tone: "warning" });
  if (input.payments.some((payment) => payment.status === "COMPLETED")) notifications.push({ title: "Pago registrado", detail: "Tu ultimo pago ya figura en el portal.", tone: "success" });
  if (input.documents.some((document) => document.informedConsent?.status === "PENDING")) notifications.push({ title: "Consentimiento pendiente", detail: "Hay un consentimiento informado pendiente de revision.", tone: "warning" });
  return notifications;
}

export function patientInitials(firstName: string, lastName: string) {
  return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
}
