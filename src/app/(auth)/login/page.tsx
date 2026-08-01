import { loginAction } from "@/modules/identity/api/actions";

export default function LoginPage() {
  return (
    <main className="auth-screen">
      <section className="auth-panel">
        <h1>Global Clinic OS</h1>
        <p className="muted">Acceso seguro</p>
        <form action={loginAction} className="form">
          <label className="field">
            <span>Email</span>
            <input name="email" type="email" required defaultValue="admin@globalclinic.test" />
          </label>
          <label className="field">
            <span>Contrasena</span>
            <input name="password" type="password" required defaultValue="Demo12345!" />
          </label>
          <button className="button" type="submit">Ingresar</button>
        </form>
        <p><a className="muted" href="/forgot-password">Recuperar contrasena</a></p>
      </section>
    </main>
  );
}
