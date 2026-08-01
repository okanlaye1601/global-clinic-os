import { notFound, redirect } from "next/navigation";
import { updateAppointmentAction } from "@/modules/scheduling/api/actions";
import { getAppointmentById } from "@/modules/scheduling/application/appointment-service";
import { getSchedulingOptions } from "@/modules/scheduling/application/scheduling-options-service";
import { AppointmentForm } from "@/modules/scheduling/presentation/appointment-form";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { AccessDeniedError, NotFoundError } from "@/shared/errors/app-error";
import { auditAccessDenied } from "@/shared/rbac/audit-denial";
import { requirePermission } from "@/shared/rbac/permissions";

export default async function EditAppointmentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const { session, tenant } = await requireAuthenticatedContext();
  const { id } = await params;
  let appointment;
  try {
    await requirePermission(tenant, { module: "scheduling", action: "UPDATE", scope: "CLINIC" });
    appointment = await getAppointmentById(tenant, session, id);
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      await auditAccessDenied(session, tenant, "scheduling", error.message);
      redirect("/access-denied");
    }
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
  const options = await getSchedulingOptions(tenant);
  const error = (await searchParams).error === "past-date" ? "La cita no puede programarse en una fecha pasada." : undefined;
  return (
    <div className="grid">
      <h1>Editar / reprogramar cita</h1>
      <section className="panel">
        <AppointmentForm action={updateAppointmentAction.bind(null, appointment.id)} appointment={appointment} error={error} {...options} submitLabel="Guardar cita" />
      </section>
    </div>
  );
}
