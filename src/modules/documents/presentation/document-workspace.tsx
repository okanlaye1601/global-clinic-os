import Link from "next/link";
import { ClinicalDocumentCategory, ClinicalDocumentSourceType, ClinicalDocumentVisibility } from "@prisma/client";
import { Bot } from "lucide-react";
import type { AISuggestionView } from "@/modules/ai/presentation/ai-suggestion-components";
import { AISuggestionDrawer } from "@/modules/ai/presentation/ai-suggestion-components";
import { generateDocumentDraftAction } from "@/modules/ai/api/actions";
import { acceptConsentAction, archiveDocumentAction, changeDocumentVisibilityAction, createConsentAction, createDocumentVersionAction, declineConsentAction, generateDocumentAction, printDocumentAction, uploadDocumentAction, voidDocumentAction } from "@/modules/documents/api/actions";
import { sourceTypeLabel } from "@/modules/documents/domain/document";
import { Badge, Card, EmptyState } from "@/shared/ui/components";

type DocumentView = {
  id: string;
  title: string;
  description: string | null;
  category: ClinicalDocumentCategory;
  status: string;
  visibility: ClinicalDocumentVisibility;
  sourceType: ClinicalDocumentSourceType;
  currentVersionId: string | null;
  updatedAt: Date;
  createdBy: { name: string };
  currentVersion: { versionNumber: number; content: string | null; fileName: string | null; mimeType: string | null; createdAt: Date } | null;
  versions: Array<{ id: string; versionNumber: number; fileName: string | null; mimeType: string | null; createdAt: Date; createdBy: { name: string } }>;
  informedConsent: null | { id: string; status: string; acceptedAt: Date | null; declinedAt: Date | null; revokedAt: Date | null; acceptedVersionId: string | null; professional: { name: string } | null };
};

type TemplateView = { id: string; name: string; category: ClinicalDocumentCategory; content: string; active: boolean };
type RelatedOption = { id: string; name?: string; title?: string; budgetNumber?: string; version?: number; receiptNumber?: string };

export function DocumentWorkspace({ patientId, documents, templates, treatmentPlans, budgets, payments, aiSuggestions = [] }: { patientId: string; documents: DocumentView[]; templates: TemplateView[]; treatmentPlans: RelatedOption[]; budgets: RelatedOption[]; payments: RelatedOption[]; aiSuggestions?: AISuggestionView[] }) {
  const visible = documents.filter((document) => document.visibility === "PATIENT_VISIBLE").length;
  const pending = documents.filter((document) => document.informedConsent?.status === "PENDING").length;
  const recent = documents.slice(0, 8);
  return (
    <section className="dashboard-grid">
      <div className="grid">
        <Card>
          <div className="payment-summary-grid">
            <Summary label="Documentos" value={String(documents.length)} />
            <Summary label="Visibles portal" value={String(visible)} />
            <Summary label="Consentimientos pendientes" value={String(pending)} />
            <Summary label="Ultima actualizacion" value={documents[0]?.updatedAt.toLocaleDateString("es-AR") ?? "Sin actividad"} />
          </div>
        </Card>
        <Card>
          <h2>Expediente documental</h2>
          {recent.length ? <div className="grid">{recent.map((document) => <DocumentCard document={document} key={document.id} patientId={patientId} />)}</div> : (
            <EmptyState title="Todavia no hay documentos en el expediente" description="Sube un archivo o genera un documento desde una plantilla." />
          )}
        </Card>
      </div>
      <div className="grid">
        <AISuggestionDrawer patientId={patientId} suggestions={aiSuggestions} />
        <UploadDocumentForm patientId={patientId} treatmentPlans={treatmentPlans} budgets={budgets} payments={payments} />
        <GenerateDocumentForm patientId={patientId} templates={templates} treatmentPlans={treatmentPlans} budgets={budgets} payments={payments} />
        <ConsentForm patientId={patientId} templates={templates.filter((template) => template.category === "INFORMED_CONSENT")} treatmentPlans={treatmentPlans} />
      </div>
    </section>
  );
}

export function DocumentCard({ document, patientId }: { document: DocumentView; patientId: string }) {
  return (
    <Link className="document-card" href={`/patients/${patientId}/documents/${document.id}`}>
      <div>
        <strong>{document.title}</strong>
        <p className="muted">{document.category} - {sourceTypeLabel(document.sourceType)} - v{document.currentVersion?.versionNumber ?? "-"}</p>
      </div>
      <Badge>{documentStatusLabel(document.status)}</Badge>
      <Badge>{visibilityLabel(document.visibility)}</Badge>
      {document.informedConsent ? <Badge>{consentStatusLabel(document.informedConsent.status)}</Badge> : null}
    </Link>
  );
}

export function DocumentDetail({ document, patientId }: { document: DocumentView; patientId: string }) {
  return (
    <div className="grid">
      <Card>
        <div className="section-header">
          <div>
            <p className="ui-eyebrow">Documento</p>
            <h1>{document.title}</h1>
            <p className="muted">{document.category} - v{document.currentVersion?.versionNumber ?? "-"} - {document.createdBy.name}</p>
          </div>
          <Badge>{visibilityLabel(document.visibility)}</Badge>
        </div>
        {document.currentVersion?.content ? <article className="document-preview">{document.currentVersion.content}</article> : (
          <div className="document-preview">
            <p>{document.currentVersion?.fileName ?? "Archivo sin nombre"}</p>
            <Link href={`/patients/${patientId}/documents/${document.id}/download`}>Descargar archivo protegido</Link>
          </div>
        )}
        <div className="patient-admin-actions">
          <form action={printDocumentAction.bind(null, patientId, document.id)}><button className="ui-button ui-button-secondary" type="submit">Imprimir</button></form>
          <form action={archiveDocumentAction.bind(null, patientId, document.id)}><button className="ui-button ui-button-secondary" type="submit">Archivar</button></form>
          <form action={voidDocumentAction.bind(null, patientId, document.id)}><button className="ui-button ui-button-secondary" type="submit">Invalidar</button></form>
        </div>
      </Card>
      <Card>
        <h2>Nueva version</h2>
        <form className="form" action={createDocumentVersionAction.bind(null, patientId, document.id)}>
          <input name="title" defaultValue={document.title} />
          <select name="visibility" defaultValue={document.visibility}>
            {Object.values(ClinicalDocumentVisibility).map((visibility) => <option key={visibility} value={visibility}>{visibilityLabel(visibility)}</option>)}
          </select>
          <textarea name="content" defaultValue={document.currentVersion?.content ?? ""} placeholder="Contenido generado" />
          <input name="file" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" />
          <button className="ui-button ui-button-primary" type="submit">Crear version</button>
        </form>
      </Card>
      <Card>
        <h2>Visibilidad</h2>
        <form className="form" action={changeDocumentVisibilityAction.bind(null, patientId, document.id)}>
          <select name="visibility" defaultValue={document.visibility}>
            {Object.values(ClinicalDocumentVisibility).map((visibility) => <option key={visibility} value={visibility}>{visibilityLabel(visibility)}</option>)}
          </select>
          <button className="ui-button ui-button-secondary" type="submit">Cambiar visibilidad</button>
        </form>
      </Card>
      {document.informedConsent ? <ConsentDecision patientId={patientId} consent={document.informedConsent} /> : null}
      <Card>
        <h2>Historial de versiones</h2>
        <div className="grid">
          {document.versions.map((version) => (
            <div className="statement-row" key={version.id}>
              <strong>Version {version.versionNumber}</strong>
              <span>{version.fileName ?? version.mimeType ?? "Contenido generado"}</span>
              <span>{version.createdBy.name}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

export function DocumentPrint({ document }: { document: DocumentView }) {
  return (
    <main className="document-print">
      <header>
        <div className="budget-logo">Global Clinic OS</div>
        <div>
          <h1>{document.title}</h1>
          <p>{document.category} - Version {document.currentVersion?.versionNumber ?? "-"}</p>
        </div>
      </header>
      <article>{document.currentVersion?.content ?? document.description ?? "Documento cargado como archivo adjunto."}</article>
    </main>
  );
}

function UploadDocumentForm({ patientId, treatmentPlans, budgets, payments }: { patientId: string; treatmentPlans: RelatedOption[]; budgets: RelatedOption[]; payments: RelatedOption[] }) {
  return (
    <Card>
      <h2>Subir documento</h2>
      <form className="form" action={uploadDocumentAction.bind(null, patientId)}>
        <input name="title" placeholder="Titulo" required />
        <select name="category" defaultValue="OTHER">{Object.values(ClinicalDocumentCategory).map((category) => <option key={category} value={category}>{category}</option>)}</select>
        <select name="visibility" defaultValue="INTERNAL">{Object.values(ClinicalDocumentVisibility).map((visibility) => <option key={visibility} value={visibility}>{visibility}</option>)}</select>
        <RelatedSelect name="relatedTreatmentPlanId" label="Tratamiento relacionado" items={treatmentPlans} />
        <RelatedSelect name="relatedBudgetId" label="Presupuesto relacionado" items={budgets} />
        <RelatedSelect name="relatedPaymentId" label="Pago relacionado" items={payments} />
        <textarea name="description" placeholder="Descripcion" />
        <input name="file" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" required />
        <button className="ui-button ui-button-primary" type="submit">Subir documento</button>
      </form>
    </Card>
  );
}

function GenerateDocumentForm({ patientId, templates, treatmentPlans, budgets, payments }: { patientId: string; templates: TemplateView[]; treatmentPlans: RelatedOption[]; budgets: RelatedOption[]; payments: RelatedOption[] }) {
  return (
    <Card>
      <h2>Generar desde plantilla</h2>
      <details className="template-row" style={{ marginBottom: 12 }}>
        <summary><strong>Mejorar borrador con Copilot</strong></summary>
        <form className="form" action={generateDocumentDraftAction.bind(null, patientId)} style={{ marginTop: 12 }}>
          <select name="documentCategory" defaultValue="CERTIFICATE">{Object.values(ClinicalDocumentCategory).map((category) => <option key={category} value={category}>{categoryLabel(category)}</option>)}</select>
          <textarea name="templateContent" placeholder="Texto de plantilla o borrador actual" rows={4} required />
          <input name="allowedVariables" placeholder="Variables autorizadas, ej: patient.fullName, clinic.name" />
          <input name="tone" placeholder="Tono: claro, formal, simple..." />
          <input name="draftGoal" placeholder="Objetivo: simplificar, completar, mejorar claridad..." />
          <button className="ui-button ui-button-secondary" type="submit"><Bot size={16} /> Preparar borrador</button>
        </form>
      </details>
      <form className="form" action={generateDocumentAction.bind(null, patientId)}>
        <input name="title" placeholder="Titulo" required />
        <select name="templateId" required defaultValue="">{templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}</select>
        <select name="category" defaultValue="CERTIFICATE">{Object.values(ClinicalDocumentCategory).map((category) => <option key={category} value={category}>{categoryLabel(category)}</option>)}</select>
        <select name="visibility" defaultValue="PATIENT_VISIBLE">{Object.values(ClinicalDocumentVisibility).map((visibility) => <option key={visibility} value={visibility}>{visibilityLabel(visibility)}</option>)}</select>
        <RelatedSelect name="relatedTreatmentPlanId" label="Tratamiento relacionado" items={treatmentPlans} />
        <RelatedSelect name="relatedBudgetId" label="Presupuesto relacionado" items={budgets} />
        <RelatedSelect name="relatedPaymentId" label="Pago relacionado" items={payments} />
        <textarea name="content" placeholder="Contenido renderizado o texto final" required />
        <button className="ui-button ui-button-secondary" type="submit">Generar documento</button>
      </form>
    </Card>
  );
}

function ConsentForm({ patientId, templates, treatmentPlans }: { patientId: string; templates: TemplateView[]; treatmentPlans: RelatedOption[] }) {
  return (
    <Card>
      <h2>Crear consentimiento</h2>
      <form className="form" action={createConsentAction.bind(null, patientId)}>
        <select name="templateId" required defaultValue="">{templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}</select>
        <RelatedSelect name="treatmentPlanId" label="Tratamiento relacionado" items={treatmentPlans} />
        <input name="witnessName" placeholder="Testigo" />
        <textarea name="notes" placeholder="Notas" />
        <button className="ui-button ui-button-primary" type="submit">Crear consentimiento</button>
      </form>
    </Card>
  );
}

function ConsentDecision({ patientId, consent }: { patientId: string; consent: NonNullable<DocumentView["informedConsent"]> }) {
  return (
    <Card>
      <h2>Decision del consentimiento</h2>
      <form className="form" action={acceptConsentAction.bind(null, patientId, consent.id)}>
        <input name="acceptedByPatientName" placeholder="Nombre de quien acepta" />
        <input name="patientDocumentNumber" placeholder="Documento" />
        <input name="witnessName" placeholder="Testigo" />
        <textarea name="notes" placeholder="Notas" />
        <button className="ui-button ui-button-primary" disabled={consent.status !== "PENDING"} type="submit">Registrar aceptacion</button>
        <button className="ui-button ui-button-secondary" disabled={consent.status !== "PENDING"} formAction={declineConsentAction.bind(null, patientId, consent.id)} type="submit">Registrar rechazo</button>
      </form>
    </Card>
  );
}

function RelatedSelect({ name, label, items }: { name: string; label: string; items: RelatedOption[] }) {
  return (
    <select name={name} defaultValue="">
      <option value="">{label}</option>
      {items.map((item) => <option key={item.id} value={item.id}>{item.name ?? item.title ?? item.receiptNumber ?? `${item.budgetNumber} V${item.version}`}</option>)}
    </select>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return <div><span>{label}</span><strong>{value}</strong></div>;
}

function documentStatusLabel(status: string) {
  return ({ DRAFT: "Borrador", ACTIVE: "Activo", ARCHIVED: "Archivado", VOIDED: "Invalidado" } as Record<string, string>)[status] ?? status;
}

function visibilityLabel(visibility: ClinicalDocumentVisibility) {
  return {
    INTERNAL: "Interno",
    PATIENT_VISIBLE: "Visible para paciente"
  }[visibility];
}

function consentStatusLabel(status: string) {
  return ({ PENDING: "Pendiente", ACCEPTED: "Aceptado", DECLINED: "Rechazado", REVOKED: "Revocado" } as Record<string, string>)[status] ?? status;
}

function categoryLabel(category: ClinicalDocumentCategory) {
  return ({
    INFORMED_CONSENT: "Consentimiento informado",
    CERTIFICATE: "Certificado",
    PRESCRIPTION: "Indicacion o receta",
    EXAM_RESULT: "Resultado de estudio",
    IMAGE: "Imagen",
    RADIOGRAPH: "Radiografia",
    CLINICAL_NOTE: "Nota clinica",
    IDENTIFICATION: "Identificacion",
    INSURANCE: "Seguro",
    BUDGET: "Presupuesto",
    RECEIPT: "Recibo",
    OTHER: "Otro"
  } as Record<string, string>)[category] ?? category;
}
