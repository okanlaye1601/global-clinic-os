"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { AppointmentStatus } from "@prisma/client";
import { ZodError } from "zod";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import {
  cancelAppointment,
  changeAppointmentStatus,
  completeAppointmentConsultation,
  createAppointment,
  markAppointmentArrival,
  markAppointmentNoShow,
  startAppointmentConsultation,
  updateAppointment
} from "@/modules/scheduling/application/appointment-service";
import { resolveRequestId } from "@/shared/logging/request-id";

function appointmentInputFromForm(formData: FormData) {
  const startsAtRaw = String(formData.get("startsAt") ?? "");
  return {
    patientId: String(formData.get("patientId") ?? ""),
    professionalId: String(formData.get("professionalId") ?? ""),
    clinicId: String(formData.get("clinicId") ?? ""),
    startsAt: new Date(startsAtRaw),
    durationMinutes: Number(formData.get("durationMinutes") ?? 30),
    reason: String(formData.get("reason") ?? ""),
    administrativeNotes: String(formData.get("administrativeNotes") ?? ""),
    status: String(formData.get("status") ?? "SCHEDULED") as AppointmentStatus
  };
}

export async function createAppointmentAction(formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  let appointment;
  try {
    appointment = await createAppointment(tenant, session.userId, await resolveRequestId(), appointmentInputFromForm(formData));
  } catch (error) {
    if (isPastAppointmentError(error)) redirect("/schedule/new?error=past-date");
    throw error;
  }
  revalidatePath("/schedule");
  redirect(`/schedule/${appointment.id}`);
}

export async function updateAppointmentAction(appointmentId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  try {
    await updateAppointment(tenant, session.userId, await resolveRequestId(), appointmentId, appointmentInputFromForm(formData));
  } catch (error) {
    if (isPastAppointmentError(error)) redirect(`/schedule/${appointmentId}/edit?error=past-date`);
    throw error;
  }
  revalidatePath("/schedule");
  revalidatePath(`/schedule/${appointmentId}`);
  redirect(`/schedule/${appointmentId}`);
}

export async function cancelAppointmentAction(appointmentId: string) {
  const { session, tenant } = await requireAuthenticatedContext();
  await cancelAppointment(tenant, session.userId, await resolveRequestId(), appointmentId);
  revalidatePath("/schedule");
  revalidatePath(`/schedule/${appointmentId}`);
}

export async function changeAppointmentStatusAction(appointmentId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  await changeAppointmentStatus(tenant, session, await resolveRequestId(), appointmentId, String(formData.get("status")) as AppointmentStatus);
  revalidatePath("/schedule");
  revalidatePath(`/schedule/${appointmentId}`);
}

export async function markAppointmentArrivalAction(appointmentId: string) {
  const { session, tenant } = await requireAuthenticatedContext();
  await markAppointmentArrival(tenant, session, await resolveRequestId(), appointmentId);
  revalidatePath("/schedule");
  revalidatePath("/dashboard");
  revalidatePath(`/schedule/${appointmentId}`);
  redirect(`/schedule?selected=${appointmentId}`);
}

export async function startAppointmentConsultationAction(appointmentId: string, patientId: string) {
  const { session, tenant } = await requireAuthenticatedContext();
  await startAppointmentConsultation(tenant, session, await resolveRequestId(), appointmentId);
  revalidatePath("/schedule");
  revalidatePath("/dashboard");
  redirect(`/patients/${patientId}`);
}

export async function completeAppointmentConsultationAction(appointmentId: string) {
  const { session, tenant } = await requireAuthenticatedContext();
  await completeAppointmentConsultation(tenant, session, await resolveRequestId(), appointmentId);
  revalidatePath("/schedule");
  revalidatePath("/dashboard");
  redirect(`/schedule?finish=${appointmentId}`);
}

export async function markAppointmentNoShowAction(appointmentId: string) {
  const { session, tenant } = await requireAuthenticatedContext();
  await markAppointmentNoShow(tenant, session, await resolveRequestId(), appointmentId);
  revalidatePath("/schedule");
  revalidatePath("/dashboard");
  redirect(`/schedule?selected=${appointmentId}`);
}

function isPastAppointmentError(error: unknown) {
  return error instanceof ZodError && error.issues.some((issue) => issue.path.includes("startsAt") && issue.message.includes("fecha pasada"));
}
