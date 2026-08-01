import Link from "next/link";
import { Bot } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { generateClinicalSummaryAction, generateEvolutionDraftAction } from "@/modules/ai/api/actions";
import { listPatientAISuggestions } from "@/modules/ai/application/copilot-service";
import { AISuggestionDrawer } from "@/modules/ai/presentation/ai-suggestion-components";
import { addClinicalAttachmentAction, addClinicalEvolutionNoteAction, saveClinicalRecordAction } from "@/modules/clinical/api/actions";
import { canEditClinicalRecord, getClinicalRecordView } from "@/modules/clinical/application/clinical-record-service";
import { getPatientWorkspaceData } from "@/modules/patients/application/patient-workspace-service";
import { InfoCard, Timeline, WorkspaceLayout } from "@/modules/patients/presentation/workspace";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { AccessDeniedError, NotFoundError } from "@/shared/errors/app-error";
import { auditAccessDenied } from "@/shared/rbac/audit-denial";
import { EmptyState } from "@/shared/ui/components";

const fields = [
  ["summary", "Resumen clinico"],
  ["consultationReason", "Motivo de consulta"],
  ["medicalHistory", "Antecedentes medicos"],
  ["allergies", "Alergias"],
  ["currentMedication", "Medicacion actual"],
  ["systemicDiseases", "Enfermedades sistemicas"],
  ["relevantHabits", "Habitos relevantes"],
  ["generalObservations", "Observaciones generales"]
] as const;

export default async function ClinicalRecordPage({ params }: { params: Promise<{ id: string }> }) {
  const { session, tenant } = await requireAuthenticatedContext();
  const { id } = await params;
  let view;

  try {
    view = await getClinicalRecordView(tenant, id);
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      await auditAccessDenied(session, tenant, "clinical", error.message);
      redirect("/access-denied");
    }
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  const editable = await canEditClinicalRecord(tenant);
  const record = view.clinicalRecord;
  const [workspaceData, aiSuggestions] = await Promise.all([
    getPatientWorkspaceData(tenant, session, view.patient.id),
    listPatientAISuggestions(tenant, view.patient.id, ["CLINICAL_SUMMARY", "EVOLUTION_DRAFT"])
  ]);

  return (
    <WorkspaceLayout activeTab="clinical" data={workspaceData}>
      <InfoCard title="Historia clinica" action={<Link href={`/patients/${view.patient.id}`}>Volver al resumen</Link>}>
        <div className="workspace-filter-bar">
          <span className="badge">Versionado activo</span>
          <span className="badge">Auditoria completa</span>
          <span className="badge">{editable ? "Edicion habilitada" : "Solo lectura"}</span>
        </div>
      </InfoCard>

      <AISuggestionDrawer
        patientId={view.patient.id}
        suggestions={aiSuggestions}
        regenerateAction={(
          <form action={generateClinicalSummaryAction.bind(null, view.patient.id)}>
            <button className="ui-button ui-button-secondary" type="submit"><Bot size={16} /> Resumir historia</button>
          </form>
        )}
      />

      <section className="panel">
        <h2>Resumen del expediente</h2>
        <form className="form" action={saveClinicalRecordAction.bind(null, view.patient.id)}>
          <div className="grid grid-2">
            {fields.map(([name, label]) => (
              <label className="field" key={name}>
                <span>{label}</span>
                <textarea name={name} defaultValue={record?.[name] ?? ""} disabled={!editable} rows={4} />
              </label>
            ))}
          </div>
          {editable ? (
            <>
              <label className="field">
                <span>Motivo del cambio</span>
                <input name="changeReason" placeholder="Actualizacion de control, correccion administrativa..." />
              </label>
              <button className="button" type="submit">Guardar historia clinica</button>
            </>
          ) : <p className="muted">Solo lectura para tu rol actual.</p>}
        </form>
      </section>

      <section className="grid grid-2">
        <article className="panel">
          <h2>Evolucion clinica</h2>
          {editable ? (
            <form className="form" action={addClinicalEvolutionNoteAction.bind(null, view.patient.id)}>
              <label className="field">
                <span>Nueva nota</span>
                <textarea name="note" rows={4} required />
              </label>
              <button className="button" type="submit">Agregar nota</button>
            </form>
          ) : null}
          {editable ? (
            <details className="template-row" style={{ marginTop: 16 }}>
              <summary><strong>Redactar con Copilot</strong></summary>
              <form className="form" action={generateEvolutionDraftAction.bind(null, view.patient.id)} style={{ marginTop: 12 }}>
                <label className="field"><span>Notas breves del profesional</span><textarea name="professionalNotes" rows={4} required /></label>
                <label className="field"><span>Motivo de atencion</span><input name="visitReason" /></label>
                <label className="field"><span>Informacion que desea registrar</span><textarea name="desiredRecord" rows={3} /></label>
                <button className="ui-button ui-button-secondary" type="submit"><Bot size={16} /> Generar borrador</button>
              </form>
            </details>
          ) : null}
          <div className="grid" style={{ marginTop: 16 }}>
            {record?.notes.length ? record.notes.map((note) => (
              <div className="clinical-item" key={note.id}>
                <p>{note.note}</p>
                <p className="muted">
                  {note.createdAt.toLocaleString("es-AR", { timeZone: "America/Buenos_Aires" })} - {note.authorUser.name}
                  {note.authorship === "AI_ASSISTED" ? " - Redactada con Copilot y aprobada por profesional" : ""}
                </p>
              </div>
            )) : <EmptyState title="Sin notas de evolucion" description="Las evoluciones clinicas apareceran aqui ordenadas por fecha." />}
          </div>
        </article>

        <article className="panel">
          <h2>Documentos e imagenes</h2>
          {editable ? (
            <form className="form" action={addClinicalAttachmentAction.bind(null, view.patient.id)}>
              <label className="field">
                <span>Tipo</span>
                <select name="type" defaultValue="DOCUMENT">
                  <option value="DOCUMENT">Documento</option>
                  <option value="IMAGE">Imagen</option>
                </select>
              </label>
              <label className="field"><span>Nombre del archivo</span><input name="fileName" required /></label>
              <label className="field"><span>Referencia interna</span><input name="storageKey" required placeholder="ej: expediente/demo-consentimiento.pdf" /></label>
              <label className="field"><span>Tipo MIME</span><input name="mimeType" required placeholder="application/pdf" /></label>
              <label className="field"><span>Tamano en bytes</span><input name="sizeBytes" type="number" min="1" /></label>
              <label className="field"><span>Descripcion</span><input name="description" /></label>
              <button className="button" type="submit">Registrar adjunto</button>
            </form>
          ) : null}
          <div className="grid" style={{ marginTop: 16 }}>
            {record?.attachments.length ? record.attachments.map((attachment) => (
              <div className="clinical-item" key={attachment.id}>
                <p><strong>{attachment.fileName}</strong> <span className="badge">{attachment.type}</span></p>
                <p className="muted">{attachment.mimeType} - {attachment.storageKey}</p>
                {attachment.description ? <p>{attachment.description}</p> : null}
              </div>
            )) : <EmptyState title="Sin documentos registrados" description="Los adjuntos clinicos apareceran aqui cuando se registren." />}
          </div>
        </article>
      </section>

      <section className="panel">
        <h2>Historial de modificaciones</h2>
        <table className="table">
          <thead>
            <tr>
              <th>Version</th>
              <th>Fecha</th>
              <th>Usuario</th>
              <th>Motivo</th>
            </tr>
          </thead>
          <tbody>
            {record?.versions.length ? record.versions.map((version) => (
              <tr key={version.id}>
                <td>{version.versionNumber}</td>
                <td>{version.createdAt.toLocaleString("es-AR", { timeZone: "America/Buenos_Aires" })}</td>
                <td>{version.changedByUser?.name ?? "Sistema"}</td>
                <td>{version.changeReason ?? "Sin motivo declarado"}</td>
              </tr>
            )) : (
              <tr><td colSpan={4} className="muted">Sin versiones registradas.</td></tr>
            )}
          </tbody>
        </table>
      </section>
      <InfoCard title="Timeline clinico">
        <Timeline items={workspaceData.activity.filter((item) => item.href?.includes("/clinical"))} emptyTitle="Sin actividad clinica reciente" />
      </InfoCard>
    </WorkspaceLayout>
  );
}
