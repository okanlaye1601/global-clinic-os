import Link from "next/link";
import { AppointmentStatus } from "@prisma/client";
import { CalendarPlus, CheckCircle2, Clock3, FileClock, Filter, PlayCircle, RotateCw, XCircle } from "lucide-react";
import { completeAppointmentConsultationAction, markAppointmentArrivalAction, markAppointmentNoShowAction, startAppointmentConsultationAction } from "@/modules/scheduling/api/actions";
import type { getSmartAgendaData } from "@/modules/scheduling/application/smart-agenda-service";
import {
  agendaViewLabels,
  appointmentStatusPresentation,
  formatAgendaDate,
  formatAgendaTime,
  selectedAppointmentHref
} from "@/modules/scheduling/domain/smart-agenda";
import { AlertCard, Badge, Card, EmptyState, PageHeader, SearchInput, StatCard } from "@/shared/ui/components";

type SmartAgendaData = Awaited<ReturnType<typeof getSmartAgendaData>>;

export function AgendaToolbar({ data }: { data: SmartAgendaData }) {
  return (
    <PageHeader
      eyebrow="Smart Agenda"
      title="Lista de trabajo diaria"
      description={`${agendaViewLabels[data.view]} - ${formatAgendaDate(data.appointments[0]?.startsAt ?? new Date())}`}
      action={data.canCreate ? <Link className="ui-button ui-button-primary" href="/schedule/new"><CalendarPlus size={16} /> Nueva cita</Link> : null}
    />
  );
}

export function AgendaFilters({ data }: { data: SmartAgendaData }) {
  const filters = data.filters;
  return (
    <details className="agenda-filters">
      <summary><Filter size={16} /> Filtros y navegacion</summary>
      <form className="agenda-filter-grid" action="/schedule">
        <label className="field"><span>Vista</span>
          <select name="view" defaultValue={filters.view ?? "day"}>
            <option value="day">Dia</option>
            <option value="week">Semana</option>
            <option value="month">Mes</option>
          </select>
        </label>
        <label className="field"><span>Fecha</span><input name="from" type="date" defaultValue={filters.from} /></label>
        <label className="field"><span>Profesional</span>
          <select name="professionalId" defaultValue={filters.professionalId ?? ""}>
            <option value="">Todos</option>
            {data.options.professionals.map((professional) => <option key={professional.id} value={professional.id}>{professional.name}</option>)}
          </select>
        </label>
        <label className="field"><span>Paciente</span>
          <select name="patientId" defaultValue={filters.patientId ?? ""}>
            <option value="">Todos</option>
            {data.options.patients.map((patient) => <option key={patient.id} value={patient.id}>{patient.lastName}, {patient.firstName}</option>)}
          </select>
        </label>
        <label className="field"><span>Estado</span>
          <select name="status" defaultValue={filters.status ?? ""}>
            <option value="">Todos</option>
            {Object.values(AppointmentStatus).map((status) => <option key={status} value={status}>{appointmentStatusPresentation[status].label}</option>)}
          </select>
        </label>
        <label className="field"><span>Especialidad</span><input disabled placeholder="Preparado" /></label>
        <button className="ui-button ui-button-secondary" type="submit">Aplicar filtros</button>
      </form>
    </details>
  );
}

export function AgendaWorklist({ data }: { data: SmartAgendaData }) {
  const searchParams = new URLSearchParams();
  if (data.filters.view) searchParams.set("view", data.filters.view);
  if (data.filters.from) searchParams.set("from", data.filters.from);
  if (data.filters.professionalId) searchParams.set("professionalId", data.filters.professionalId);
  if (data.filters.patientId) searchParams.set("patientId", data.filters.patientId);
  if (data.filters.status) searchParams.set("status", data.filters.status);

  return (
    <Card className="agenda-worklist">
      <div className="section-header">
        <h2>Citas</h2>
        <SearchInput placeholder="Buscar en la agenda visible" aria-label="Buscar en agenda" />
      </div>
      {data.appointments.length ? (
        <div className={`appointment-list appointment-list-${data.view}`}>
          {data.appointments.map((appointment) => (
            <AppointmentCard
              appointment={appointment}
              href={selectedAppointmentHref(searchParams, appointment.id)}
              key={appointment.id}
              selected={data.filters.selected === appointment.id}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          title="No existen citas para este dia"
          description="La lista de trabajo esta libre para la fecha y filtros seleccionados."
          action={data.canCreate ? <Link className="ui-button ui-button-secondary" href="/schedule/new">Nueva cita</Link> : null}
        />
      )}
    </Card>
  );
}

export function AppointmentCard({
  appointment,
  href,
  selected
}: {
  appointment: SmartAgendaData["appointments"][number];
  href: string;
  selected?: boolean;
}) {
  const presentation = appointmentStatusPresentation[appointment.status];
  return (
    <Link className={`appointment-card appointment-card-${presentation.tone} ${selected ? "appointment-card-selected" : ""}`} href={href}>
      <div className="appointment-time">
        <strong>{formatAgendaTime(appointment.startsAt)}</strong>
        <span>{appointment.durationMinutes} min</span>
      </div>
      <div className="appointment-body">
        <strong>{appointment.patient.firstName} {appointment.patient.lastName}</strong>
        <p>{appointment.reason}</p>
      </div>
      <div className="appointment-meta">
        <span>{appointment.professional.name}</span>
        <Badge>{presentation.label}</Badge>
      </div>
    </Link>
  );
}

export function AgendaInspector({ data }: { data: SmartAgendaData }) {
  const appointment = data.selectedAppointment;
  if (!appointment) {
    return (
      <aside className="agenda-inspector">
        <EmptyState title="Selecciona una cita" description="El detalle operativo aparecera aqui sin salir de la Agenda." />
      </aside>
    );
  }
  const alerts = appointment.patient.clinicalRecord?.allergies && appointment.patient.clinicalRecord.allergies !== "Sin alergias registradas."
    ? [appointment.patient.clinicalRecord.allergies]
    : [];
  return (
    <aside className="agenda-inspector" aria-label="Inspector de cita">
      <div className="inspector-header">
        <FileClock size={18} />
        <strong>{formatAgendaTime(appointment.startsAt)} - {appointmentStatusPresentation[appointment.status].label}</strong>
      </div>
      <div className="info-list">
        <span>Paciente</span><strong>{appointment.patient.firstName} {appointment.patient.lastName}</strong>
        <span>Telefono</span><strong>{appointment.patient.phone}</strong>
        <span>Motivo</span><strong>{appointment.reason}</strong>
        <span>Profesional</span><strong>{appointment.professional.name}</strong>
        <span>Duracion</span><strong>{appointment.durationMinutes} min</strong>
      </div>
      {appointment.administrativeNotes ? <AlertCard title="Observaciones"><p className="muted">{appointment.administrativeNotes}</p></AlertCard> : null}
      {alerts.length ? alerts.map((alert) => <AlertCard key={alert} title="Alerta clinica" tone="danger"><p className="muted">{alert}</p></AlertCard>) : null}
      <div className="grid" style={{ gap: 8 }}>
        {data.canUpdate ? (
          <form action={markAppointmentArrivalAction.bind(null, appointment.id)}>
            <button className="ui-button ui-button-secondary" type="submit"><Clock3 size={16} /> Marcar llegada</button>
          </form>
        ) : null}
        <form action={startAppointmentConsultationAction.bind(null, appointment.id, appointment.patientId)}>
          <button className="ui-button ui-button-primary" type="submit"><PlayCircle size={16} /> Iniciar consulta</button>
        </form>
        <form action={completeAppointmentConsultationAction.bind(null, appointment.id)}>
          <button className="ui-button ui-button-secondary" type="submit"><CheckCircle2 size={16} /> Finalizar consulta</button>
        </form>
        <form action={markAppointmentNoShowAction.bind(null, appointment.id)}>
          <button className="ui-button ui-button-secondary" type="submit"><XCircle size={16} /> No asistio</button>
        </form>
        <Link className="ui-button ui-button-secondary" href={`/schedule/${appointment.id}/edit`}><RotateCw size={16} /> Reprogramar</Link>
        <Link className="ui-button ui-button-secondary" href={`/patients/${appointment.patientId}`}>Abrir expediente</Link>
      </div>
      {data.nextAppointment ? <p className="muted">Proxima cita: {formatAgendaTime(data.nextAppointment.startsAt)} con {data.nextAppointment.professional.name}</p> : null}
    </aside>
  );
}

export function ConsultationFlow({ data }: { data: SmartAgendaData }) {
  const appointment = data.filters.finish ? data.appointments.find((item) => item.id === data.filters.finish) : null;
  if (!appointment) return null;
  return (
    <aside className="agenda-finish-drawer" aria-label="Finalizar consulta">
      <div className="inspector-header">
        <CheckCircle2 size={18} />
        <strong>Finalizar consulta</strong>
      </div>
      <p className="muted">{appointment.patient.firstName} {appointment.patient.lastName}</p>
      <div className="grid" style={{ gap: 8 }}>
        <Link className="ui-button ui-button-secondary" href={`/patients/${appointment.patientId}/clinical`}>Registrar evolucion</Link>
        <Link className="ui-button ui-button-secondary" href={`/patients/${appointment.patientId}/odontogram`}>Actualizar odontograma</Link>
        <Link className="ui-button ui-button-secondary" href={`/patients/${appointment.patientId}/documents`}>Crear documento</Link>
        <Link className="ui-button ui-button-secondary" href={`/patients/${appointment.patientId}/documents`}>Generar indicaciones</Link>
        <Link className="ui-button ui-button-secondary" href={`/patients/${appointment.patientId}/documents`}>Crear consentimiento</Link>
        <Link className="ui-button ui-button-secondary" href={`/patients/${appointment.patientId}/documents`}>Adjuntar estudio</Link>
        <Link className="ui-button ui-button-secondary" href="/schedule/new">Agendar control</Link>
        <button className="ui-button ui-button-secondary" disabled type="button">Registrar pago</button>
      </div>
      <Link className="ui-button ui-button-ghost" href="/schedule"><XCircle size={16} /> Cerrar</Link>
    </aside>
  );
}

export function AgendaTimeline({ data }: { data: SmartAgendaData }) {
  return (
    <Card className="agenda-timeline">
      <h2>Timeline del dia</h2>
      {data.timeline.length ? (
        <div className="timeline">
          {data.timeline.map((event) => (
            <div className="timeline-item" key={event.id}>
              <span className="timeline-dot" />
              <div>
                <strong>{event.label}</strong>
                <p className="muted">{formatAgendaTime(event.time)} - {event.actor}</p>
              </div>
            </div>
          ))}
        </div>
      ) : <EmptyState title="Sin actividad para mostrar" description="Los movimientos del dia apareceran aqui." />}
    </Card>
  );
}

export function AgendaStats({ data }: { data: SmartAgendaData }) {
  return (
    <section className="grid grid-4">
      <StatCard label="Confirmadas" value={data.confirmedCount} icon={<CheckCircle2 size={18} />} />
      <StatCard label="Esperando" value={data.waitingCount} icon={<Clock3 size={18} />} />
      <StatCard label="Pendientes" value={data.pendingCount} icon={<FileClock size={18} />} />
      <StatCard label="Total visible" value={data.appointments.length} icon={<CalendarPlus size={18} />} />
    </section>
  );
}
