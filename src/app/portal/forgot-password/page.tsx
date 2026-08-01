export default function PatientPortalForgotPasswordPage() {
  return (
    <main className="auth-screen">
      <section className="auth-panel">
        <h1>Recuperar acceso</h1>
        <form className="form">
          <label className="field">
            <span>Email</span>
            <input name="email" type="email" required />
          </label>
          <button className="button" type="submit">Solicitar enlace</button>
        </form>
        <p className="muted">Recuperacion basica reservada para envio transaccional futuro.</p>
      </section>
    </main>
  );
}
