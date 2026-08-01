export default function AccessDeniedPage() {
  return (
    <main className="auth-screen">
      <section className="auth-panel">
        <h1>Acceso denegado</h1>
        <p className="muted">Tu rol activo no permite esta accion.</p>
        <a className="button" href="/dashboard">Volver</a>
      </section>
    </main>
  );
}
