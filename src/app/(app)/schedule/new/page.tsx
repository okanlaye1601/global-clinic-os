import { redirect } from "next/navigation";
import { createAppointmentAction } from "@/modules/scheduling/api/actions";
import { AppointmentForm } from "@/modules/scheduling/presentation/appointment-form";
import { getSchedulingOptions } from "@/modules/scheduling/application/scheduling-options-service";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { requirePermission } from "@/shared/rbac/permissions";
import { AccessDeniedError } from "@/shared/errors/app-error";
import { auditAccessDenied } from "@/shared/rbac/audit-denial";

export default async function NewAppointmentPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { session, tenant } = await requireAuthenticatedContext();
  try {
    await requirePermission(tenant, { module: "scheduling", action: "CREATE", scope: "CLINIC" });
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      await auditAccessDenied(session, tenant, "scheduling", error.message);
      redirect("/access-denied");
    }
    throw error;
  }
  const options = await getSchedulingOptions(tenant);
  const error = (await searchParams).error === "past-date" ? "La cita no puede programarse en una fecha pasada." : undefined;
  return (
    <div className="grid">
      <h1>Nueva cita</h1>
      <section className="panel">
        <AppointmentForm action={createAppointmentAction} error={error} {...options} submitLabel="Crear cita" />
      </section>
    </div>
  );
}
