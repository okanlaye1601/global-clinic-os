import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";

export default async function ProfilePage() {
  const { session } = await requireAuthenticatedContext();
  return (
    <div className="grid">
      <h1>Perfil</h1>
      <section className="panel">
        <p><strong>Nombre:</strong> {session.name}</p>
        <p><strong>Email:</strong> {session.email}</p>
        <p><strong>Rol activo:</strong> {session.roleCode}</p>
      </section>
    </div>
  );
}
