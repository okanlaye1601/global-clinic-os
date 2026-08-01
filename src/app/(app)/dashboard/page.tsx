import Link from "next/link";
import { Banknote, Bot, CalendarCheck, Clock3, CreditCard, FilePlus2, HeartPulse, Send, UserRoundCheck, UsersRound } from "lucide-react";
import { generateDailySummaryAction } from "@/modules/ai/api/actions";
import { listDashboardAISuggestions } from "@/modules/ai/application/copilot-service";
import { AISuggestionPreview } from "@/modules/ai/presentation/ai-suggestion-components";
import { getDashboardData } from "@/modules/dashboard/application/dashboard-service";
import { appointmentStatusHuman } from "@/modules/dashboard/domain/dashboard";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { AlertCard, Badge, Card, EmptyState, PageHeader, StatCard } from "@/shared/ui/components";

export default async function DashboardPage() {
  const { session, tenant } = await requireAuthenticatedContext();
  const [data, aiSummaries] = await Promise.all([
    getDashboardData(tenant, session),
    listDashboardAISuggestions(tenant)
  ]);
  const today = new Date().toLocaleDateString("es-AR", {
    timeZone: "America/Buenos_Aires",
    weekday: "long",
    day: "numeric",
    month: "long"
  });

  return (
    <div className="grid">
      <PageHeader
        eyebrow="Dashboard"
        title={`Hola, ${session.name}`}
        description={`Resumen operativo para ${today}.`}
        action={<Link className="ui-button ui-button-primary" href="/patients"><FilePlus2 size={16} /> Nueva atencion</Link>}
      />

      <section className="grid grid-4" aria-label="Indicadores del dia">
        <StatCard label="Pacientes de hoy" value={data.kpis.patientsToday} hint="Citas programadas en la sucursal" icon={<UsersRound size={20} />} />
        <StatCard label="En consulta" value={data.kpis.inProgress} hint="Atenciones activas" icon={<CalendarCheck size={20} />} />
        <StatCard label="Pacientes esperando" value={data.kpis.waiting} hint="Estado en espera" icon={<Clock3 size={20} />} />
        <StatCard label="Consultas finalizadas" value={data.kpis.completed} hint="Ciclo clinico cerrado" icon={<UserRoundCheck size={20} />} />
      </section>

      <section className="grid grid-4" aria-label="Indicadores de presupuestos">
        <StatCard label="Presupuestos pendientes" value={data.kpis.budgetsPending} hint="Borradores y enviados" icon={<FilePlus2 size={20} />} />
        <StatCard label="Aceptados hoy" value={data.kpis.budgetsAcceptedToday} hint="Aceptados total o parcialmente" icon={<CalendarCheck size={20} />} />
        <StatCard label="Expirados" value={data.kpis.budgetsExpired} hint="Sin aceptacion vigente" icon={<Clock3 size={20} />} />
        <StatCard label="Enviados" value={data.kpis.budgetsSent} hint="Pendientes de respuesta" icon={<Send size={20} />} />
      </section>

      <section className="grid grid-4" aria-label="Indicadores operativos de pagos">
        <StatCard label="Cobrado hoy" value={data.kpis.collectedToday} hint="Pagos completados" icon={<CreditCard size={20} />} />
        <StatCard label="Saldo pendiente" value={data.kpis.pendingBalance} hint="Presupuestos aceptados" icon={<FilePlus2 size={20} />} />
        <StatCard label="Pagos hoy" value={data.kpis.paymentsToday} hint="Recibos registrados" icon={<Send size={20} />} />
        <StatCard label="Caja" value={data.kpis.cashStatus} hint="Estado operativo" icon={<Banknote size={20} />} />
      </section>

      <section className="dashboard-grid">
        <Card>
          <div className="section-header">
            <div>
              <p className="ui-eyebrow">Copilot operativo</p>
              <h2>Resumen del dia</h2>
            </div>
            <form action={generateDailySummaryAction}>
              <button className="ui-button ui-button-secondary" type="submit"><Bot size={16} /> Generar</button>
            </form>
          </div>
          {aiSummaries[0] ? <AISuggestionPreview suggestion={aiSummaries[0]} /> : (
            <EmptyState title="Sin resumen IA generado" description="El resumen usa solo datos agregados del dia y no ejecuta acciones." />
          )}
        </Card>

        <Card>
          <h2>Agenda de hoy</h2>
          {data.appointments.status === "no-permission" ? (
            <EmptyState title="Sin permisos para ver agenda" description="Tu rol actual no tiene acceso a esta seccion." />
          ) : data.appointments.status === "error" ? (
            <EmptyState title="No pudimos cargar la agenda" description="Intenta nuevamente en unos minutos." />
          ) : data.appointments.data.length ? (
            <div>
              {data.appointments.data.map((appointment) => (
                <div className="appointment-row" key={appointment.id}>
                  <strong>{appointment.startsAt.toLocaleTimeString("es-AR", { timeZone: "America/Buenos_Aires", hour: "2-digit", minute: "2-digit" })}</strong>
                  <div>
                    <Link href={`/patients/${appointment.patientId}`}>{appointment.patient.firstName} {appointment.patient.lastName}</Link>
                    <p className="muted" style={{ marginBottom: 0 }}>{appointment.reason}</p>
                  </div>
                  <span>{appointment.professional.name}</span>
                  <Badge>{appointmentStatusHuman[appointment.status]}</Badge>
                  <Link href={`/schedule/${appointment.id}`}>Abrir</Link>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="Sin citas para hoy" description="La agenda del dia esta libre en esta sucursal." />
          )}
        </Card>

        <Card>
          <h2>Alertas</h2>
          {data.alerts.status === "no-permission" ? (
            <EmptyState title="Sin permisos para alertas" description="No hay informacion visible para tu rol actual." />
          ) : data.alerts.data.length ? (
            <div className="grid">
              {data.alerts.data.map((alert, index) => (
                <AlertCard key={`${alert.title}-${index}`} title={alert.title} tone={alert.tone}>
                  <p className="muted" style={{ marginBottom: 0 }}>{alert.description}</p>
                </AlertCard>
              ))}
            </div>
          ) : (
            <EmptyState title="Sin alertas relevantes" description="No hay alergias destacadas, cancelaciones ni citas sin confirmar." />
          )}
        </Card>
      </section>

      <section className="dashboard-grid">
        <Card>
          <h2>Pacientes esperando</h2>
          {data.waitingPatients.status === "no-permission" ? (
            <EmptyState title="Sin permisos para espera" description="Tu rol actual no puede consultar esta lista." />
          ) : data.waitingPatients.data.length ? (
            <div>
              {data.waitingPatients.data.map((item) => (
                <div className="waiting-row" key={item.id}>
                  <strong>{item.patientName}</strong>
                  <span>{item.arrivedAt.toLocaleTimeString("es-AR", { timeZone: "America/Buenos_Aires", hour: "2-digit", minute: "2-digit" })}</span>
                  <Badge>{item.waitingMinutes} min</Badge>
                  <Link href={`/patients/${item.patientId}/clinical`}>Abrir expediente</Link>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="Nadie en espera" description="No hay pacientes marcados como en espera ahora." />
          )}
        </Card>

        <Card>
          <h2>Actividad reciente</h2>
          {data.activity.status === "no-permission" ? (
            <EmptyState title="Actividad no disponible" description="Tu rol actual no tiene acceso a auditoria." />
          ) : data.activity.status === "error" ? (
            <EmptyState title="No pudimos cargar la actividad" description="La informacion se actualizara cuando vuelva a estar disponible." />
          ) : data.activity.data.length ? (
            <div>
              {data.activity.data.map((event) => (
                <div className="activity-row" key={event.id}>
                  <span className="ui-stat-icon"><HeartPulse size={16} /></span>
                  <div>
                    <strong>{event.text}</strong>
                    <p className="muted" style={{ marginBottom: 0 }}>{event.createdAt.toLocaleString("es-AR", { timeZone: "America/Buenos_Aires" })}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState title="Sin actividad reciente" description="Aun no hay movimientos registrados para esta sucursal." />
          )}
        </Card>
      </section>
    </div>
  );
}
