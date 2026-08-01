import { patientPortalLoginAction } from "@/modules/patients/api/portal-actions";

export default function PatientPortalLoginPage() {
  return (
    <main className="auth-screen">
      <section className="auth-panel">
        <h1>Portal del Paciente</h1>
        <p className="muted">Acceso independiente para pacientes</p>
        <form action={patientPortalLoginAction} className="form">
          <label className="field">
            <span>Email</span>
            <input name="email" type="email" required defaultValue="paciente@globalclinic.test" />
          </label>
          <label className="field">
            <span>Contrasena</span>
            <input name="password" type="password" required defaultValue="Paciente12345!" />
          </label>
          <button className="button" type="submit">Ingresar</button>
        </form>
        <p><a className="muted" href="/portal/forgot-password">Recuperar acceso</a></p>
      </section>
    </main>
  );
}
