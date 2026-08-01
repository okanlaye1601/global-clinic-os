import { redirect } from "next/navigation";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { listAuditEvents } from "@/modules/audit/application/audit-query-service";
import { AccessDeniedError } from "@/shared/errors/app-error";
import { auditAccessDenied } from "@/shared/rbac/audit-denial";

export default async function AuditPage() {
  const { session, tenant } = await requireAuthenticatedContext();
  let events;
  try {
    events = await listAuditEvents(tenant);
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      await auditAccessDenied(session, tenant, "audit", error.message);
      redirect("/access-denied");
    }
    throw error;
  }

  return (
    <div className="grid">
      <h1>Auditoria</h1>
      <section className="panel">
        <table className="table">
          <thead><tr><th>Fecha</th><th>Accion</th><th>Modulo</th><th>Actor</th></tr></thead>
          <tbody>
            {events.map((event) => (
              <tr key={event.id}>
                <td>{event.createdAt.toISOString()}</td>
                <td>{event.action}</td>
                <td>{event.module}</td>
                <td>{event.actorUser?.email ?? "sistema"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
