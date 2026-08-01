import Link from "next/link";
import {
  CalendarPlus,
  FileText,
  MoreHorizontal,
  Printer,
  Stethoscope,
  Upload,
  WandSparkles
} from "lucide-react";
import type { ReactNode } from "react";
import type { getPatientWorkspaceData } from "@/modules/patients/application/patient-workspace-service";
import { patientAgeLabel, patientWorkspaceTabs, type PatientWorkspaceTab, workspaceTabHref } from "@/modules/patients/domain/patient-workspace";
import { AlertCard, Card, EmptyState } from "@/shared/ui/components";

type WorkspaceData = Awaited<ReturnType<typeof getPatientWorkspaceData>>;

export function WorkspaceLayout({
  data,
  activeTab,
  children,
  inspector
}: {
  data: WorkspaceData;
  activeTab: PatientWorkspaceTab;
  children: ReactNode;
  inspector?: ReactNode;
}) {
  return (
    <div className="workspace">
      <div className="workspace-main">
        <PatientHeader data={data} />
        <PatientActionBar data={data} />
        <StickyTabs activeTab={activeTab} patientId={data.patient.id} />
        {children}
      </div>
      <WorkspaceInspector>{inspector}</WorkspaceInspector>
    </div>
  );
}

export function PatientHeader({ data }: { data: WorkspaceData }) {
  const patient = data.patient;
  return (
    <section className="patient-header">
      <div>
        <p className="ui-eyebrow">Patient Workspace</p>
        <h1>{patient.firstName} {patient.lastName}</h1>
        <div className="patient-meta">
          <span>{patient.documentType} {patient.documentNumber}</span>
          <span>{patientAgeLabel(patient.createdAt)}</span>
          <span>{patient.phone}</span>
          {patient.email ? <span>{patient.email}</span> : null}
          <span>{patient.clinic.name}</span>
        </div>
      </div>
      <div className="patient-header-actions">
        <HeaderMetric label="Proxima cita" value={data.upcomingAppointment ? formatDateTime(data.upcomingAppointment.startsAt) : "Sin cita"} />
        <HeaderMetric label="Alertas" value={data.alerts.length ? `${data.alerts.length} activa` : "Sin alertas"} tone={data.alerts.length ? "danger" : "neutral"} />
      </div>
    </section>
  );
}

export function PatientActionBar({ data }: { data: WorkspaceData }) {
  const patientId = data.patient.id;
  return (
    <div className="patient-action-bar" aria-label="Acciones rapidas del paciente">
      <QuickAction href={`/patients/${patientId}/clinical`} icon={<Stethoscope size={16} />} label="Nueva evolucion" enabled={data.permissions.canCreateClinical} />
      <QuickAction href={`/patients/${patientId}/odontogram`} icon={<FileText size={16} />} label="Actualizar odontograma" enabled={data.permissions.canUpdateOdontogram} />
      <QuickAction href="/schedule/new" icon={<CalendarPlus size={16} />} label="Nueva cita" enabled={data.permissions.canManageSchedule} />
      <QuickAction href={`/patients/${patientId}/clinical`} icon={<Upload size={16} />} label="Registrar documento" enabled={data.permissions.canCreateClinical} />
      <button className="ui-button ui-button-secondary ui-button-sm" type="button"><Printer size={16} /> Imprimir</button>
      <button className="ui-button ui-button-ghost ui-button-sm" type="button"><MoreHorizontal size={16} /> Mas acciones</button>
    </div>
  );
}

export function StickyTabs({ patientId, activeTab }: { patientId: string; activeTab: PatientWorkspaceTab }) {
  return (
    <nav className="workspace-tabs" aria-label="Secciones del paciente">
      {patientWorkspaceTabs.map((tab) => (
        <Link aria-current={activeTab === tab.href ? "page" : undefined} href={workspaceTabHref(patientId, tab.href)} key={tab.href}>
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

export function InfoCard({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <Card className="info-card">
      <SectionHeader title={title} action={action} />
      {children}
    </Card>
  );
}

export function SectionHeader({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="section-header">
      <h2>{title}</h2>
      {action}
    </div>
  );
}

export function QuickAction({ href, icon, label, enabled = true }: { href: string; icon: ReactNode; label: string; enabled?: boolean }) {
  if (!enabled) {
    return <span className="quick-action-disabled">{icon}{label}</span>;
  }
  return <Link className="ui-button ui-button-secondary ui-button-sm" href={href}>{icon}{label}</Link>;
}

export function ClinicalAlert({ title, description }: { title: string; description: string }) {
  return <AlertCard title={title} tone="danger"><p className="muted" style={{ marginBottom: 0 }}>{description}</p></AlertCard>;
}

export function Timeline({ items, emptyTitle = "Sin actividad registrada" }: { items: Array<{ id: string; createdAt: Date; user: string; description: string; href?: string }>; emptyTitle?: string }) {
  if (!items.length) {
    return <EmptyState title={emptyTitle} description="La actividad aparecera aqui cuando existan movimientos del paciente." />;
  }
  return (
    <div className="timeline">
      {items.map((item) => <TimelineItem item={item} key={item.id} />)}
    </div>
  );
}

export function TimelineItem({ item }: { item: { createdAt: Date; user: string; description: string; href?: string } }) {
  const content = (
    <>
      <span className="timeline-dot" />
      <div>
        <strong>{item.description}</strong>
        <p className="muted" style={{ marginBottom: 0 }}>{formatDateTime(item.createdAt)} - {item.user}</p>
      </div>
    </>
  );
  return item.href ? <Link className="timeline-item" href={item.href}>{content}</Link> : <div className="timeline-item">{content}</div>;
}

export function WorkspaceInspector({ children }: { children?: ReactNode }) {
  return (
    <aside className="workspace-inspector">
      <div className="inspector-header">
        <WandSparkles size={18} />
        <strong>Inspector</strong>
      </div>
      {children ?? <p className="muted">Panel preparado para asistencia contextual mas adelante.</p>}
    </aside>
  );
}

export function WorkspaceEmptyTab({ title, description, actionLabel }: { title: string; description: string; actionLabel: string }) {
  return (
    <InfoCard title={title}>
      <EmptyState
        title={description}
        description="Este espacio quedo preparado dentro del Patient Workspace para mantener el flujo clinico ordenado."
        action={<button className="ui-button ui-button-secondary" type="button">{actionLabel}</button>}
      />
    </InfoCard>
  );
}

function HeaderMetric({ label, value, tone = "neutral" }: { label: string; value: string; tone?: "neutral" | "danger" }) {
  return (
    <div className={`header-metric header-metric-${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function formatDateTime(date: Date) {
  return date.toLocaleString("es-AR", { timeZone: "America/Buenos_Aires", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}
