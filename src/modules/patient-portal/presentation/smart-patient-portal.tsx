import Link from "next/link";
import type { ReactNode } from "react";
import {
  Bell,
  CalendarCheck,
  CreditCard,
  Download,
  FileCheck2,
  FileText,
  HeartPulse,
  IdCard,
  ReceiptText,
  ShieldCheck,
  UserRound,
  WalletCards
} from "lucide-react";
import { patientPortalLogoutAction } from "@/modules/patients/api/portal-actions";
import {
  averageTreatmentProgress,
  buildPortalNotifications,
  calculatePortalBalance,
  patientInitials,
  splitPortalAppointments,
  treatmentProgress
} from "@/modules/patient-portal/domain/portal";

type Patient = {
  firstName: string;
  lastName: string;
  documentType: string;
  documentNumber: string;
  phone: string;
  email: string | null;
  createdAt: Date;
  clinic: { name: string };
};

type Appointment = {
  id: string;
  startsAt: Date;
  durationMinutes: number;
  reason: string;
  status: string;
  professional: { name: string };
  clinic: { name: string };
};

type TreatmentPlan = {
  id: string;
  name: string;
  description: string | null;
  status: string;
  professional: { name: string } | null;
  procedures: Array<{ id: string; name: string; status: string; toothNumber: number | null; professional: { name: string } | null }>;
};

type Budget = {
  id: string;
  budgetNumber: string;
  version: number;
  title: string;
  status: string;
  total: unknown;
  currency: string;
  expiresAt: Date;
  items: Array<{ status: string; total: unknown }>;
  payments: Array<{ status: string; amount: unknown }>;
};

type Payment = {
  id: string;
  receiptNumber: string;
  status: string;
  amount: unknown;
  currency: string;
  paidAt: Date;
  paymentMethod: { name: string };
};

type Document = {
  id: string;
  title: string;
  category: string;
  status: string;
  updatedAt: Date;
  currentVersion: { fileName: string | null; mimeType: string | null } | null;
  informedConsent: { status: string } | null;
};

type SharedExplanation = {
  id: string;
  finalContent: string | null;
  generatedContent: string;
  sharedWithPatientAt: Date | null;
};

type Props = {
  patient: Patient;
  email: string;
  appointments: Appointment[];
  treatmentPlans: TreatmentPlan[];
  budgets: Budget[];
  payments: Payment[];
  documents: Document[];
  sharedExplanations: SharedExplanation[];
};

const navItems = [
  ["Inicio", "#home"],
  ["Mis citas", "#appointments"],
  ["Tratamientos", "#treatments"],
  ["Presupuestos", "#budgets"],
  ["Pagos", "#payments"],
  ["Documentos", "#documents"],
  ["Consentimientos", "#consents"],
  ["Mi perfil", "#profile"]
] as const;

export function SmartPatientPortal({ patient, email, appointments, treatmentPlans, budgets, payments, documents, sharedExplanations }: Props) {
  const { upcoming, history, nextAppointment } = splitPortalAppointments(appointments);
  const balance = calculatePortalBalance(budgets);
  const treatmentState = averageTreatmentProgress(treatmentPlans);
  const latestDocument = documents[0] ?? null;
  const latestPayment = payments.find((payment) => payment.status === "COMPLETED") ?? null;
  const consents = documents.filter((document) => document.informedConsent);
  const notifications = buildPortalNotifications({ nextAppointment, documents, budgets, payments });

  return (
    <main className="patient-portal-shell">
      <aside className="patient-portal-sidebar" aria-label="Navegacion del portal">
        <div className="patient-portal-brand">
          <span className="patient-portal-mark">GC</span>
          <div>
            <strong>Global Clinic</strong>
            <span>{patient.clinic.name}</span>
          </div>
        </div>
        <nav className="patient-portal-nav">
          {navItems.map(([label, href]) => (
            <a href={href} key={href}>{label}</a>
          ))}
        </nav>
        <div className="patient-portal-account">
          <span className="patient-avatar">{patientInitials(patient.firstName, patient.lastName)}</span>
          <div>
            <strong>{patient.firstName} {patient.lastName}</strong>
            <span>{email}</span>
          </div>
        </div>
      </aside>

      <section className="patient-portal-main">
        <header className="patient-portal-topbar">
          <div>
            <span className="patient-portal-eyebrow">Portal del Paciente</span>
            <h1>Hola, {patient.firstName}</h1>
          </div>
          <div className="patient-portal-topbar-actions">
            <a className="portal-action ghost" href="#notifications"><Bell size={17} /> Notificaciones</a>
            <form action={patientPortalLogoutAction}>
              <button className="portal-action" type="submit">Salir</button>
            </form>
          </div>
        </header>

        <section className="portal-hero" id="home">
          <div>
            <p>Tu espacio privado para seguir citas, tratamientos, pagos y documentos de la clinica.</p>
            <div className="portal-quick-actions">
              <a href="#appointments"><CalendarCheck size={17} /> Ver citas</a>
              <a href="#documents"><FileText size={17} /> Documentos</a>
              <a href="#payments"><WalletCards size={17} /> Estado de cuenta</a>
            </div>
          </div>
          <div className="portal-next-card">
            <span>Proxima cita</span>
            {nextAppointment ? (
              <>
                <strong>{formatDate(nextAppointment.startsAt)}</strong>
                <p>{formatTime(nextAppointment.startsAt)} con {nextAppointment.professional.name}</p>
                <small>{nextAppointment.reason}</small>
              </>
            ) : (
              <>
                <strong>Sin citas proximas</strong>
                <p>Cuando la clinica programe una cita, aparecera aqui.</p>
              </>
            )}
          </div>
        </section>

        <section className="portal-summary-grid" aria-label="Resumen">
          <PortalMetric icon={<HeartPulse size={20} />} label="Tratamiento" value={`${treatmentState}%`} detail="avance promedio" />
          <PortalMetric icon={<CreditCard size={20} />} label="Saldo pendiente" value={formatMoney(balance, "ARS")} detail="segun presupuestos aceptados" />
          <PortalMetric icon={<FileText size={20} />} label="Ultimo documento" value={latestDocument?.title ?? "Sin documentos"} detail={latestDocument ? documentLabel(latestDocument.category) : "compartidos"} />
          <PortalMetric icon={<ReceiptText size={20} />} label="Ultimo pago" value={latestPayment ? formatMoney(Number(latestPayment.amount), latestPayment.currency) : "Sin pagos"} detail={latestPayment?.receiptNumber ?? "registrados"} />
        </section>

        <section className="portal-section" id="appointments">
          <SectionHeader icon={<CalendarCheck size={19} />} title="Mis citas" detail="Proximas e historial" />
          <div className="portal-two-columns">
            <PortalList title="Proximas">
              {upcoming.length ? upcoming.map((appointment) => <AppointmentItem appointment={appointment} key={appointment.id} />) : <PortalEmpty text="No tienes citas proximas." />}
            </PortalList>
            <PortalList title="Historial">
              {history.length ? history.slice(0, 6).map((appointment) => <AppointmentItem appointment={appointment} key={appointment.id} compact />) : <PortalEmpty text="No hay citas anteriores." />}
            </PortalList>
          </div>
        </section>

      <section className="portal-section" id="treatments">
        <SectionHeader icon={<HeartPulse size={19} />} title="Mis tratamientos" detail="Planes, procedimientos y progreso" />
        <div className="portal-card-grid">
          {treatmentPlans.length ? treatmentPlans.map((plan) => <TreatmentCard key={plan.id} plan={plan} />) : <PortalEmpty text="Aun no tienes tratamientos visibles." />}
        </div>
        {sharedExplanations.length ? (
          <div className="portal-list-card">
            <h3>Explicaciones aprobadas</h3>
            {sharedExplanations.map((item) => (
              <article className="portal-feature-card" key={item.id}>
                <strong>Explicacion de tratamiento</strong>
                <p>{item.sharedWithPatientAt ? `Compartida el ${formatDate(item.sharedWithPatientAt)}` : "Compartida por tu clinica"}</p>
                <div className="document-preview">{item.finalContent ?? item.generatedContent}</div>
              </article>
            ))}
          </div>
        ) : null}
      </section>

        <section className="portal-section" id="budgets">
          <SectionHeader icon={<FileCheck2 size={19} />} title="Mis presupuestos" detail="Pendientes, aceptados y vencidos" />
          <div className="portal-card-grid">
            {budgets.length ? budgets.map((budget) => <BudgetCard budget={budget} key={budget.id} />) : <PortalEmpty text="No tienes presupuestos disponibles." />}
          </div>
        </section>

        <section className="portal-section" id="payments">
          <SectionHeader icon={<WalletCards size={19} />} title="Mis pagos" detail="Historial, recibos y saldo" />
          <div className="portal-account-card">
            <div>
              <span>Saldo pendiente</span>
              <strong>{formatMoney(balance, "ARS")}</strong>
            </div>
            <div>
              <span>Pagado historico</span>
              <strong>{formatMoney(payments.filter((payment) => payment.status === "COMPLETED").reduce((sum, payment) => sum + Number(payment.amount), 0), "ARS")}</strong>
            </div>
          </div>
          <div className="portal-list-card">
            {payments.length ? payments.map((payment) => <PaymentItem payment={payment} key={payment.id} />) : <PortalEmpty text="No hay pagos registrados." />}
          </div>
        </section>

        <section className="portal-section" id="documents">
          <SectionHeader icon={<FileText size={19} />} title="Mis documentos" detail="Documentos visibles, indicaciones, certificados y recetas" />
          <div className="portal-card-grid">
            {documents.length ? documents.map((document) => <DocumentCard document={document} key={document.id} />) : <PortalEmpty text="La clinica aun no compartio documentos." />}
          </div>
        </section>

        <section className="portal-section" id="consents">
          <SectionHeader icon={<ShieldCheck size={19} />} title="Consentimientos" detail="Informados y vinculados a tu atencion" />
          <div className="portal-list-card">
            {consents.length ? consents.map((document) => <ConsentItem document={document} key={document.id} />) : <PortalEmpty text="No tienes consentimientos visibles." />}
          </div>
        </section>

        <section className="portal-section" id="notifications">
          <SectionHeader icon={<Bell size={19} />} title="Notificaciones" detail="Centro preparado para avisos del paciente" />
          <div className="portal-notification-grid">
            {notifications.length ? notifications.map((notification) => (
              <article className={`portal-notification portal-notification-${notification.tone}`} key={notification.title}>
                <strong>{notification.title}</strong>
                <p>{notification.detail}</p>
              </article>
            )) : <PortalEmpty text="No hay notificaciones por ahora." />}
          </div>
        </section>

        <section className="portal-section" id="profile">
          <SectionHeader icon={<UserRound size={19} />} title="Mi perfil" detail="Datos personales y contacto" />
          <div className="portal-profile-card">
            <Info label="Nombre" value={`${patient.firstName} ${patient.lastName}`} />
            <Info label="Documento" value={`${patient.documentType} ${patient.documentNumber}`} />
            <Info label="Telefono" value={patient.phone} />
            <Info label="Email" value={patient.email ?? email} />
            <Info label="Clinica" value={patient.clinic.name} />
            <button className="portal-action ghost" type="button">Solicitar actualizacion</button>
          </div>
        </section>
      </section>
    </main>
  );
}

function PortalMetric({ icon, label, value, detail }: { icon: ReactNode; label: string; value: string; detail: string }) {
  return (
    <article className="portal-metric">
      <span>{icon}</span>
      <div>
        <p>{label}</p>
        <strong>{value}</strong>
        <small>{detail}</small>
      </div>
    </article>
  );
}

function SectionHeader({ icon, title, detail }: { icon: ReactNode; title: string; detail: string }) {
  return (
    <div className="portal-section-header">
      <span>{icon}</span>
      <div>
        <h2>{title}</h2>
        <p>{detail}</p>
      </div>
    </div>
  );
}

function PortalList({ title, children }: { title: string; children: ReactNode }) {
  return (
    <article className="portal-list-card">
      <h3>{title}</h3>
      {children}
    </article>
  );
}

function AppointmentItem({ appointment, compact = false }: { appointment: Appointment; compact?: boolean }) {
  return (
    <article className="portal-timeline-item">
      <div className="portal-date-pill">
        <strong>{formatTime(appointment.startsAt)}</strong>
        <span>{formatDate(appointment.startsAt)}</span>
      </div>
      <div>
        <strong>{appointment.reason}</strong>
        <p>{appointment.professional.name} · {appointment.clinic.name}</p>
        <span className={`portal-status portal-status-${appointment.status.toLowerCase()}`}>{appointmentStatusLabel(appointment.status)}</span>
      </div>
      {!compact ? (
        <div className="portal-visual-actions">
          <button type="button">Solicitar cambio</button>
          <button type="button">Confirmar asistencia</button>
          <button type="button">Cancelar</button>
        </div>
      ) : null}
    </article>
  );
}

function TreatmentCard({ plan }: { plan: TreatmentPlan }) {
  const progress = treatmentProgress(plan);
  return (
    <article className="portal-feature-card">
      <div className="portal-card-heading">
        <div>
          <strong>{plan.name}</strong>
          <p>{plan.professional?.name ?? "Profesional por asignar"}</p>
        </div>
        <span className={`portal-status portal-status-${plan.status.toLowerCase()}`}>{treatmentStatusLabel(plan.status)}</span>
      </div>
      <div className="portal-progress" aria-label={`Progreso ${progress}%`}>
        <span style={{ width: `${progress}%` }} />
      </div>
      <p>{progress}% completado · {plan.procedures.length} procedimientos</p>
      <div className="portal-mini-list">
        {plan.procedures.slice(0, 4).map((procedure) => (
          <span key={procedure.id}>{procedure.name} · {procedureStatusLabel(procedure.status)}</span>
        ))}
      </div>
    </article>
  );
}

function BudgetCard({ budget }: { budget: Budget }) {
  return (
    <article className="portal-feature-card">
      <div className="portal-card-heading">
        <div>
          <strong>{budget.budgetNumber} V{budget.version}</strong>
          <p>{budget.title}</p>
        </div>
        <span className={`portal-status portal-status-${budget.status.toLowerCase()}`}>{budgetStatusLabel(budget.status)}</span>
      </div>
      <strong className="portal-money">{formatMoney(Number(budget.total), budget.currency)}</strong>
      <p>Vence el {formatDate(budget.expiresAt)}</p>
      <button className="portal-action ghost" type="button">Ver PDF</button>
    </article>
  );
}

function PaymentItem({ payment }: { payment: Payment }) {
  return (
    <article className="portal-payment-row">
      <div>
        <strong>{payment.receiptNumber}</strong>
        <p>{payment.paymentMethod.name} · {formatDate(payment.paidAt)}</p>
      </div>
      <span className={`portal-status portal-status-${payment.status.toLowerCase()}`}>{paymentStatusLabel(payment.status)}</span>
      <strong>{formatMoney(Number(payment.amount), payment.currency)}</strong>
      <button className="portal-icon-action" type="button" aria-label="Descargar recibo"><Download size={16} /></button>
    </article>
  );
}

function DocumentCard({ document }: { document: Document }) {
  return (
    <article className="portal-feature-card">
      <div className="portal-card-heading">
        <div>
          <strong>{document.title}</strong>
          <p>{documentLabel(document.category)} · {formatDate(document.updatedAt)}</p>
        </div>
        <FileText size={20} />
      </div>
      <p>{document.currentVersion?.fileName ?? "Documento generado por la clinica"}</p>
      <div className="portal-card-actions">
        <Link className="portal-action ghost" href={`/portal/documents/${document.id}`}>Vista previa</Link>
        <Link className="portal-icon-action" href={`/portal/documents/${document.id}/download`} aria-label="Descargar documento"><Download size={16} /></Link>
      </div>
    </article>
  );
}

function ConsentItem({ document }: { document: Document }) {
  return (
    <article className="portal-payment-row">
      <div>
        <strong>{document.title}</strong>
        <p>{formatDate(document.updatedAt)}</p>
      </div>
      <span className={`portal-status portal-status-${document.informedConsent?.status.toLowerCase() ?? "active"}`}>{consentStatusLabel(document.informedConsent?.status ?? "")}</span>
      <Link className="portal-action ghost" href={`/portal/documents/${document.id}`}>Ver</Link>
    </article>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function PortalEmpty({ text }: { text: string }) {
  return <div className="portal-empty"><IdCard size={18} /><span>{text}</span></div>;
}

function formatDate(date: Date) {
  return date.toLocaleDateString("es-AR", { timeZone: "America/Buenos_Aires", day: "2-digit", month: "short" });
}

function formatTime(date: Date) {
  return date.toLocaleTimeString("es-AR", { timeZone: "America/Buenos_Aires", hour: "2-digit", minute: "2-digit" });
}

function formatMoney(value: number, currency: string) {
  return value.toLocaleString("es-AR", { style: "currency", currency });
}

function appointmentStatusLabel(status: string) {
  return label(status, { SCHEDULED: "Programada", CONFIRMED: "Confirmada", WAITING: "En espera", IN_PROGRESS: "En atencion", COMPLETED: "Completada", ATTENDED: "Atendida", CANCELLED: "Cancelada", NO_SHOW: "Ausente", ABSENT: "Ausente" });
}

function treatmentStatusLabel(status: string) {
  return label(status, { DRAFT: "Borrador", PROPOSED: "Propuesto", ACCEPTED: "Aceptado", IN_PROGRESS: "En curso", COMPLETED: "Completado", CANCELLED: "Cancelado" });
}

function procedureStatusLabel(status: string) {
  return label(status, { PENDING: "Pendiente", SCHEDULED: "Agendado", IN_PROGRESS: "En curso", COMPLETED: "Completado", CANCELLED: "Cancelado" });
}

function budgetStatusLabel(status: string) {
  return label(status, { DRAFT: "Borrador", SENT: "Pendiente", ACCEPTED: "Aceptado", PARTIALLY_ACCEPTED: "Parcial", REJECTED: "Rechazado", EXPIRED: "Vencido" });
}

function paymentStatusLabel(status: string) {
  return label(status, { COMPLETED: "Registrado", CANCELLED: "Anulado" });
}

function consentStatusLabel(status: string) {
  return label(status, { DRAFT: "Borrador", PENDING: "Pendiente", ACCEPTED: "Aceptado", DECLINED: "Rechazado", REVOKED: "Revocado" });
}

function documentLabel(category: string) {
  return label(category, { INFORMED_CONSENT: "Consentimiento", CERTIFICATE: "Certificado", PRESCRIPTION: "Receta", EXAM_RESULT: "Resultado", IMAGE: "Imagen", RADIOGRAPH: "Radiografia", BUDGET: "Presupuesto", RECEIPT: "Recibo", OTHER: "Documento" });
}

function label(value: string, labels: Record<string, string>) {
  return labels[value] ?? value.replaceAll("_", " ").toLowerCase();
}
