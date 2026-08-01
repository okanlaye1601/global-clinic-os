import { AppointmentStatus } from "@prisma/client";
import { z } from "zod";

export const appointmentInputSchema = z.object({
  patientId: z.string().min(1),
  professionalId: z.string().min(1),
  clinicId: z.string().min(1),
  startsAt: z.coerce.date(),
  durationMinutes: z.coerce.number().int().min(10).max(480),
  reason: z.string().trim().min(2).max(160),
  administrativeNotes: z.string().trim().max(500).optional().or(z.literal("")),
  status: z.nativeEnum(AppointmentStatus).default("SCHEDULED")
}).superRefine((value, ctx) => {
  if (value.startsAt.getTime() < Date.now()) {
    ctx.addIssue({ code: "custom", path: ["startsAt"], message: "La cita no puede programarse en una fecha pasada." });
  }
});

export const appointmentStatusSchema = z.object({
  status: z.nativeEnum(AppointmentStatus)
});

export type AppointmentInput = z.infer<typeof appointmentInputSchema>;

export function calculateEndsAt(startsAt: Date, durationMinutes: number) {
  return new Date(startsAt.getTime() + durationMinutes * 60 * 1000);
}

export function overlaps(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date) {
  return aStart < bEnd && aEnd > bStart;
}

const validTransitions: Record<AppointmentStatus, AppointmentStatus[]> = {
  SCHEDULED: ["CONFIRMED", "CANCELLED", "NO_SHOW", "ABSENT"],
  CONFIRMED: ["WAITING", "IN_PROGRESS", "CANCELLED", "NO_SHOW", "ABSENT"],
  WAITING: ["IN_PROGRESS", "CANCELLED", "NO_SHOW", "ABSENT"],
  IN_PROGRESS: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  NO_SHOW: [],
  ATTENDED: [],
  CANCELLED: [],
  ABSENT: []
};

export function canTransitionAppointment(from: AppointmentStatus, to: AppointmentStatus) {
  return validTransitions[from]?.includes(to) ?? false;
}

export function assertAppointmentTransition(from: AppointmentStatus, to: AppointmentStatus) {
  if (from === to) return;
  if (!canTransitionAppointment(from, to)) {
    throw new Error(`Transicion de cita invalida: ${from} -> ${to}`);
  }
}
