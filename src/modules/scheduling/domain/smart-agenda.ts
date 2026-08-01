import { AppointmentStatus, AuditAction } from "@prisma/client";

export const agendaViewLabels = {
  day: "Dia",
  week: "Semana",
  month: "Mes"
} as const;

export const appointmentStatusPresentation: Record<AppointmentStatus, { label: string; tone: "neutral" | "info" | "success" | "warning" | "danger"; signal: string }> = {
  SCHEDULED: { label: "Programada", tone: "info", signal: "Pendiente" },
  CONFIRMED: { label: "Confirmada", tone: "success", signal: "Lista" },
  WAITING: { label: "Esperando", tone: "warning", signal: "Llegada" },
  IN_PROGRESS: { label: "En consulta", tone: "info", signal: "Activa" },
  COMPLETED: { label: "Finalizada", tone: "success", signal: "Cerrada" },
  NO_SHOW: { label: "No asistio", tone: "neutral", signal: "Ausente" },
  ATTENDED: { label: "Finalizada", tone: "success", signal: "Atendida" },
  CANCELLED: { label: "Cancelada", tone: "danger", signal: "Cancelada" },
  ABSENT: { label: "No asistio", tone: "neutral", signal: "Ausente" }
};

export const agendaTimelineActionLabels: Partial<Record<AuditAction, string>> = {
  APPOINTMENT_CREATED: "Cita creada",
  APPOINTMENT_UPDATED: "Cita actualizada",
  APPOINTMENT_RESCHEDULED: "Cita reprogramada",
  APPOINTMENT_CANCELLED: "Cita cancelada",
  APPOINTMENT_STATUS_CHANGED: "Cambio de estado",
  APPOINTMENT_ARRIVED: "Paciente llego",
  APPOINTMENT_STARTED: "Consulta iniciada",
  APPOINTMENT_COMPLETED: "Consulta finalizada",
  CLINICAL_RECORD_UPDATED: "Historia actualizada",
  CLINICAL_NOTE_CREATED: "Evolucion registrada",
  ODONTOGRAM_ENTRY_UPDATED: "Odontograma actualizado"
};

export function formatAgendaTime(date: Date) {
  return date.toLocaleTimeString("es-AR", { timeZone: "America/Buenos_Aires", hour: "2-digit", minute: "2-digit" });
}

export function formatAgendaDate(date: Date) {
  return date.toLocaleDateString("es-AR", { timeZone: "America/Buenos_Aires", weekday: "long", day: "numeric", month: "long" });
}

export function selectedAppointmentHref(filters: URLSearchParams, appointmentId: string) {
  const params = new URLSearchParams(filters);
  params.set("selected", appointmentId);
  return `/schedule?${params.toString()}`;
}
