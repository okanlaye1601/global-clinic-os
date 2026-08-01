import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { deactivatePatientAction } from "@/modules/patients/api/actions";
import { activatePatientPortalAction, deactivatePatientPortalAction, resetPatientPortalAction } from "@/modules/patients/api/portal-actions";
import { getPatientWorkspaceData } from "@/modules/patients/application/patient-workspace-service";
import { ClinicalAlert, InfoCard, Timeline, WorkspaceLayout } from "@/modules/patients/presentation/workspace";
import { appointmentStatusHuman } from "@/modules/dashboard/domain/dashboard";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { AccessDeniedError, NotFoundError } from "@/shared/errors/app-error";
import { auditAccessDenied } from "@/shared/rbac/audit-denial";
import { prisma } from "@/shared/db/prisma";
import { Badge, EmptyState, StatCard } from "@/shared/ui/components";

export default async function PatientWorkspaceSummaryPage({ params }: { params: Promise<{ id: string }> }) {
  const { session, tenant } = await requireAuthenticatedContext();
  const { id } = await params;
  let data;

  try {
    data = await getPatientWorkspaceData(tenant, session, id);
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      await auditAccessDenied(session, tenant, "patients", error.message);
      redirect("/access-denied");
    }
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  const canUpdate = data.permissions.canUpdatePatient;
  const canDelete = data.permissions.canDeletePatient;
  const canManagePortal = data.permissions.canManagePortal;
  const portalAccount = await prisma.patientPortalAccount.findUnique({ where: { patientId: data.patient.id } });

  return (
    <WorkspaceLayout activeTab="summary" data={data}>
      <section className="grid grid-4">
        <StatCard label="Citas registradas" value={data.appointments.length} hint="Historial visible segun permisos" />
        <StatCard label="Hallazgos odontograma" value={data.odontogramEntries.length} hint="Registros activos" />
        <StatCard label="Notas clinicas" value={data.clinicalRecord?.notes.length ?? 0} hint="Ultimas notas visibles" />
        <StatCard label="Documentos" value={data.clinicalRecord?.attachments.length ?? 0} hint="Referencias registradas" />
      </section>

      <section className="dashboard-grid">
        <InfoCard title="Informacion general" action={canUpdate ? <Link href={`/patients/${data.patient.id}/edit`}>Editar</Link> : null}>
          <div className="info-list">
            <span>Documento</span><strong>{data.patient.documentType} {data.patient.documentNumber}</strong>
            <span>Telefono</span><strong>{data.patient.phone}</strong>
            <span>Email</span><strong>{data.patient.email ?? "Sin email"}</strong>
            <span>Estado</span><Badge>{data.patient.status === "ACTIVE" ? "Activo" : "Inactivo"}</Badge>
          </div>
        </InfoCard>

        <InfoCard title="Proxima cita">
          {data.upcomingAppointment ? (
            <div>
              <strong>{data.upcomingAppointment.startsAt.toLocaleString("es-AR", { timeZone: "America/Buenos_Aires" })}</strong>
              <p className="muted">{data.upcomingAppointment.professional.name} - {appointmentStatusHuman[data.upcomingAppointment.status]}</p>
              <Link href={`/schedule/${data.upcomingAppointment.id}`}>Abrir cita</Link>
            </div>
          ) : <EmptyState title="Sin proxima cita" description="Cuando exista una cita futura aparecera destacada aqui." />}
        </InfoCard>
      </section>

      <section className="dashboard-grid">
        <InfoCard title="Alertas clinicas">
          {data.alerts.length ? data.alerts.map((alert) => <ClinicalAlert description={alert.description} key={alert.title} title={alert.title} />) : (
            <EmptyState title="Sin alertas clinicas activas" description="No hay alergias relevantes registradas para destacar." />
          )}
        </InfoCard>

        <InfoCard title="Resumen de historia">
          {data.permissions.canReadClinical && data.clinicalRecord ? (
            <div>
              <p>{data.clinicalRecord.summary || "Sin resumen clinico cargado."}</p>
              <p className="muted">Ultima actualizacion: {data.clinicalRecord.updatedAt.toLocaleString("es-AR", { timeZone: "America/Buenos_Aires" })}</p>
              <Link href={`/patients/${data.patient.id}/clinical`}>Abrir historia clinica</Link>
            </div>
          ) : <EmptyState title="Historia clinica no visible" description="La informacion aparecera aqui cuando tu rol tenga acceso." />}
        </InfoCard>
      </section>

      <section className="dashboard-grid">
        <InfoCard title="Estado del odontograma">
          {data.permissions.canReadOdontogram ? (
            data.odontogramEntries.length ? (
              <div>
                <strong>{data.odontogramEntries.length} hallazgos activos</strong>
                <p className="muted">Ultimo cambio: {data.odontogramEntries[0].updatedAt.toLocaleString("es-AR", { timeZone: "America/Buenos_Aires" })}</p>
                <Link href={`/patients/${data.patient.id}/odontogram`}>Abrir odontograma</Link>
              </div>
            ) : <EmptyState title="Odontograma sin hallazgos" description="El registro visual esta listo para actualizarse." />
          ) : <EmptyState title="Odontograma no visible" description="Tu rol actual no tiene permisos para esta seccion." />}
        </InfoCard>

        <InfoCard title="Ultima consulta">
          {data.lastAppointment ? (
            <div>
              <strong>{data.lastAppointment.startsAt.toLocaleString("es-AR", { timeZone: "America/Buenos_Aires" })}</strong>
              <p className="muted">{data.lastAppointment.professional.name} - {appointmentStatusHuman[data.lastAppointment.status]}</p>
            </div>
          ) : <EmptyState title="Sin consultas previas visibles" description="Las atenciones apareceran aqui cuando existan registros." />}
        </InfoCard>
      </section>

      <InfoCard title="Timeline inicial">
        <Timeline items={data.activity} />
      </InfoCard>

      {canManagePortal || canDelete ? (
        <InfoCard title="Administracion del paciente">
          <div className="patient-admin-actions">
            {canManagePortal ? (
              <>
                <form action={activatePatientPortalAction.bind(null, data.patient.id)}>
                  <button className="ui-button ui-button-secondary" type="submit">{portalAccount ? "Activar portal" : "Crear portal"}</button>
                </form>
                {portalAccount ? (
                  <form action={resetPatientPortalAction.bind(null, data.patient.id)}>
                    <button className="ui-button ui-button-secondary" type="submit">Restablecer acceso</button>
                  </form>
                ) : null}
                {portalAccount?.status === "ACTIVE" ? (
                  <form action={deactivatePatientPortalAction.bind(null, data.patient.id)}>
                    <button className="ui-button ui-button-secondary" type="submit">Desactivar portal</button>
                  </form>
                ) : null}
              </>
            ) : null}
            {data.patient.status === "ACTIVE" && canDelete ? (
              <form action={deactivatePatientAction.bind(null, data.patient.id)}>
                <button className="ui-button ui-button-danger" type="submit">Marcar inactivo</button>
              </form>
            ) : null}
          </div>
        </InfoCard>
      ) : null}
    </WorkspaceLayout>
  );
}
