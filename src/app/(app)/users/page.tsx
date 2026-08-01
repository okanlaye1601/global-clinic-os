import { redirect } from "next/navigation";
import { RoleCode } from "@prisma/client";
import { createUserAction } from "@/modules/users/api/actions";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { listTenantUsers } from "@/modules/users/application/user-service";
import { AccessDeniedError } from "@/shared/errors/app-error";
import { auditAccessDenied } from "@/shared/rbac/audit-denial";

export default async function UsersPage() {
  const { session, tenant } = await requireAuthenticatedContext();
  let memberships;
  try {
    memberships = await listTenantUsers(tenant);
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      await auditAccessDenied(session, tenant, "users", error.message);
      redirect("/access-denied");
    }
    throw error;
  }

  return (
    <div className="grid grid-2">
      <section className="panel">
        <h1>Usuarios</h1>
        <table className="table">
          <thead><tr><th>Nombre</th><th>Email</th><th>Rol</th></tr></thead>
          <tbody>
            {memberships.map((membership) => (
              <tr key={membership.id}>
                <td>{membership.user.name}</td>
                <td>{membership.user.email}</td>
                <td>{membership.role.name}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="panel">
        <h2>Nuevo usuario</h2>
        <form action={createUserAction} className="form">
          <label className="field"><span>Nombre</span><input name="name" required /></label>
          <label className="field"><span>Email</span><input name="email" type="email" required /></label>
          <label className="field"><span>Rol</span>
            <select name="roleCode" defaultValue={RoleCode.PROFESSIONAL}>
              {Object.values(RoleCode).map((role) => <option key={role} value={role}>{role}</option>)}
            </select>
          </label>
          <label className="field"><span>Contrasena inicial</span><input name="password" type="password" required /></label>
          <button className="button" type="submit">Crear</button>
        </form>
      </section>
    </div>
  );
}
