import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { listPatients } from "@/modules/patients/application/patient-service";
import { AccessDeniedError } from "@/shared/errors/app-error";
import { auditAccessDenied } from "@/shared/rbac/audit-denial";
import { canAccess } from "@/shared/rbac/permissions";

export default async function PatientsPage({
  searchParams
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { session, tenant } = await requireAuthenticatedContext();
  const query = (await searchParams).q ?? "";
  let patients;

  try {
    patients = await listPatients(tenant, query);
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      await auditAccessDenied(session, tenant, "patients", error.message);
      redirect("/access-denied");
    }
    throw error;
  }

  const canCreate = await canAccess(tenant.roleCode, { module: "patients", action: "CREATE", scope: "CLINIC" });

  return (
    <div className="grid">
      <div className="header panel">
        <div>
          <h1>Pacientes</h1>
          <p className="muted">Datos administrativos por clinica activa</p>
        </div>
        {canCreate ? <Link className="button" href="/patients/new">Nuevo paciente</Link> : null}
      </div>
      <section className="panel">
        <form className="form" action="/patients">
          <label className="field">
            <span>Buscar por nombre, documento o telefono</span>
            <input name="q" defaultValue={query} placeholder="Ej. Demo, 10000001, +549" />
          </label>
          <button className="button" type="submit">Buscar</button>
        </form>
      </section>
      <section className="panel">
        <table className="table">
          <thead>
            <tr>
              <th>Paciente</th>
              <th>Documento</th>
              <th>Telefono</th>
              <th>Estado</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {patients.map((patient) => (
              <tr key={patient.id}>
                <td>{patient.lastName}, {patient.firstName}</td>
                <td>{patient.documentType} {patient.documentNumber}</td>
                <td>{patient.phone}</td>
                <td><span className="badge">{patient.status === "ACTIVE" ? "Activo" : "Inactivo"}</span></td>
                <td><Link href={`/patients/${patient.id}`}>Ver</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
