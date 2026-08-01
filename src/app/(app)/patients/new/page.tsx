import { redirect } from "next/navigation";
import { createPatientAction } from "@/modules/patients/api/actions";
import { PatientForm } from "@/modules/patients/presentation/patient-form";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { requirePermission } from "@/shared/rbac/permissions";
import { auditAccessDenied } from "@/shared/rbac/audit-denial";
import { AccessDeniedError } from "@/shared/errors/app-error";

export default async function NewPatientPage({
  searchParams
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { session, tenant } = await requireAuthenticatedContext();
  try {
    await requirePermission(tenant, { module: "patients", action: "CREATE", scope: "CLINIC" });
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      await auditAccessDenied(session, tenant, "patients", error.message);
      redirect("/access-denied");
    }
    throw error;
  }

  const error = (await searchParams).error;

  return (
    <div className="grid">
      <h1>Nuevo paciente</h1>
      <section className="panel">
        {error ? <p style={{ color: "var(--danger)" }}>{error}</p> : null}
        <PatientForm action={createPatientAction} submitLabel="Crear paciente" />
      </section>
    </div>
  );
}
