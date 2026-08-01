import { notFound, redirect } from "next/navigation";
import { updatePatientAction } from "@/modules/patients/api/actions";
import { getPatientById } from "@/modules/patients/application/patient-service";
import { PatientForm } from "@/modules/patients/presentation/patient-form";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { AccessDeniedError, NotFoundError } from "@/shared/errors/app-error";
import { auditAccessDenied } from "@/shared/rbac/audit-denial";

export default async function EditPatientPage({
  params,
  searchParams
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { session, tenant } = await requireAuthenticatedContext();
  const { id } = await params;
  let patient;

  try {
    patient = await getPatientById(tenant, id);
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      await auditAccessDenied(session, tenant, "patients", error.message);
      redirect("/access-denied");
    }
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  const error = (await searchParams).error;

  return (
    <div className="grid">
      <h1>Editar paciente</h1>
      <section className="panel">
        {error ? <p style={{ color: "var(--danger)" }}>{error}</p> : null}
        <PatientForm action={updatePatientAction.bind(null, patient.id)} patient={patient} submitLabel="Guardar cambios" />
      </section>
    </div>
  );
}
