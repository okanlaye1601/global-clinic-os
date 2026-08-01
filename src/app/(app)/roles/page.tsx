import { redirect } from "next/navigation";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { listRolesAndPermissions } from "@/modules/users/application/role-service";
import { AccessDeniedError } from "@/shared/errors/app-error";
import { auditAccessDenied } from "@/shared/rbac/audit-denial";

export default async function RolesPage() {
  const { session, tenant } = await requireAuthenticatedContext();
  let roles;
  try {
    roles = await listRolesAndPermissions(tenant);
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      await auditAccessDenied(session, tenant, "users", error.message);
      redirect("/access-denied");
    }
    throw error;
  }

  return (
    <div className="grid">
      <h1>Roles y permisos</h1>
      {roles.map((role) => (
        <section className="panel" key={role.id}>
          <h2>{role.name}</h2>
          <p className="muted">{role.description}</p>
          <div>
            {role.permissions.map(({ permission }) => (
              <span className="badge" key={permission.id}>{permission.module}:{permission.action}:{permission.scope}</span>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
