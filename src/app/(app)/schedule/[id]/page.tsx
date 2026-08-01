import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AppointmentStatus } from "@prisma/client";
import { cancelAppointmentAction, changeAppointmentStatusAction } from "@/modules/scheduling/api/actions";
import { getAppointmentById } from "@/modules/scheduling/application/appointment-service";
import { appointmentStatusHuman } from "@/modules/dashboard/domain/dashboard";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { AccessDeniedError, NotFoundError } from "@/shared/errors/app-error";
import { auditAccessDenied } from "@/shared/rbac/audit-denial";
import { canAccess } from "@/shared/rbac/permissions";

export default async function AppointmentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { session, tenant } = await requireAuthenticatedContext();
  const { id } = await params;
  let appointment;
  try {
    appointment = await getAppointmentById(tenant, session, id);
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      await auditAccessDenied(session, tenant, "scheduling", error.message);
      redirect("/access-denied");
    }
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
  const canClinicUpdate = await canAccess(tenant.roleCode, { module: "scheduling", action: "UPDATE", scope: "CLINIC" });
  const canOwnUpdate = appointment.professionalId === session.userId && await canAccess(tenant.roleCode, { module: "scheduling", action: "UPDATE", scope: "OWN" });
  const canUpdate = canClinicUpdate || canOwnUpdate;

  return (
    <div className="grid">
      <div className="header panel">
        <div>
          <h1>Cita</h1>
          <p className="muted">{appointment.startsAt.toLocaleString("es-AR", { timeZone: "America/Buenos_Aires" })}</p>
        </div>
        {canClinicUpdate ? <Link className="button" href={`/schedule/${appointment.id}/edit`}>Editar / reprogramar</Link> : null}
      </div>
      <section className="panel">
        <p><strong>Paciente:</strong> {appointment.patient.firstName} {appointment.patient.lastName}</p>
        <p><strong>Profesional:</strong> {appointment.professional.name}</p>
        <p><strong>Sucursal:</strong> {appointment.clinic.name}</p>
        <p><strong>Duracion:</strong> {appointment.durationMinutes} minutos</p>
        <p><strong>Estado:</strong> <span className="badge">{appointmentStatusHuman[appointment.status]}</span></p>
        <p><strong>Motivo:</strong> {appointment.reason}</p>
        <p><strong>Observaciones administrativas:</strong> {appointment.administrativeNotes ?? "Sin observaciones"}</p>
      </section>
      {canUpdate ? (
        <section className="panel">
          <h2>Cambiar estado</h2>
          <form action={changeAppointmentStatusAction.bind(null, appointment.id)} className="form">
            <select name="status" defaultValue={appointment.status}>
              {Object.values(AppointmentStatus).map((status) => <option key={status} value={status}>{appointmentStatusHuman[status]}</option>)}
            </select>
            <button className="button" type="submit">Guardar estado</button>
          </form>
        </section>
      ) : null}
      {canClinicUpdate && appointment.status !== "CANCELLED" ? (
        <section className="panel">
          <form action={cancelAppointmentAction.bind(null, appointment.id)}>
            <button className="button" type="submit">Cancelar cita</button>
          </form>
        </section>
      ) : null}
    </div>
  );
}
