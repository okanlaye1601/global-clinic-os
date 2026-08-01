import { redirect } from "next/navigation";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { listOrganizationClinics } from "@/modules/tenancy/application/tenant-service";
import { AccessDeniedError } from "@/shared/errors/app-error";
import { auditAccessDenied } from "@/shared/rbac/audit-denial";

export default async function ClinicsPage() {
  const { session, tenant } = await requireAuthenticatedContext();
  let clinics;
  try {
    clinics = await listOrganizationClinics(tenant);
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      await auditAccessDenied(session, tenant, "tenancy", error.message);
      redirect("/access-denied");
    }
    throw error;
  }

  return (
    <div className="grid">
      <h1>Clinicas y sucursales</h1>
      <section className="panel">
        <table className="table">
          <thead><tr><th>Nombre</th><th>Slug</th><th>Tenant</th></tr></thead>
          <tbody>
            {clinics.map((clinic) => (
              <tr key={clinic.id}>
                <td>{clinic.name}</td>
                <td>{clinic.slug}</td>
                <td>{clinic.id === tenant.clinicId ? <span className="badge">Activo</span> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
