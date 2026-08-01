import type { AICapabilityKey, AISuggestionStatus } from "@prisma/client";
import type { ReactNode } from "react";
import { AlertTriangle, Bot, Copy, RefreshCw, ShieldCheck } from "lucide-react";
import { feedbackAISuggestionAction, reviewAISuggestionForPatientAction } from "@/modules/ai/api/actions";
import { Badge, Button, Card, EmptyState } from "@/shared/ui/components";

export type AISuggestionView = {
  id: string;
  capability: AICapabilityKey;
  provider: string;
  model: string;
  generatedContent: string;
  finalContent: string | null;
  status: AISuggestionStatus;
  usefulness: string | null;
  sharedWithPatient: boolean;
  createdAt: Date;
  reviewedAt: Date | null;
};

export function AIStatusBadge({ status }: { status: AISuggestionStatus | "UNAVAILABLE" }) {
  return <span className={`ai-status ai-status-${status.toLowerCase()}`}>{statusLabel(status)}</span>;
}

export function AIWarningBanner() {
  return (
    <div className="ai-warning">
      <AlertTriangle size={17} />
      <span>Sugerencia generada por IA. Requiere revision profesional y no reemplaza criterio clinico.</span>
    </div>
  );
}

export function AIUnavailableState({ message = "La IA esta desactivada o no disponible. Puedes continuar manualmente." }: { message?: string }) {
  return <EmptyState title="Copilot no disponible" description={message} />;
}

export function AIUsageIndicator({ provider, model }: { provider: string; model: string }) {
  return <p className="muted">Proveedor: {provider} · Modelo: {model}</p>;
}

export function AISuggestionPreview({ suggestion }: { suggestion: AISuggestionView }) {
  return (
    <article className="ai-preview">
      <div className="section-header">
        <div>
          <strong>{capabilityLabel(suggestion.capability)}</strong>
          <AIUsageIndicator provider={suggestion.provider} model={suggestion.model} />
        </div>
        <AIStatusBadge status={suggestion.status} />
      </div>
      <AIWarningBanner />
      <div className="document-preview">{suggestion.finalContent ?? suggestion.generatedContent}</div>
      <p className="muted">{suggestion.createdAt.toLocaleString("es-AR", { timeZone: "America/Buenos_Aires" })}</p>
    </article>
  );
}

export function AIApprovalActions({ patientId, suggestion, allowCopy = true }: { patientId: string; suggestion: AISuggestionView; allowCopy?: boolean }) {
  if (suggestion.status !== "SUGGESTED") return null;
  return (
    <div className="grid">
      <form className="form" action={reviewAISuggestionForPatientAction.bind(null, patientId)}>
        <input name="suggestionId" type="hidden" value={suggestion.id} />
        <input name="status" type="hidden" value="ACCEPTED_MODIFIED" />
        <label className="field">
          <span>Contenido final revisado</span>
          <textarea name="finalContent" defaultValue={suggestion.generatedContent} rows={8} required />
        </label>
        <div className="patient-admin-actions">
          <Button type="submit" variant="primary"><ShieldCheck size={16} /> Editar y aceptar</Button>
        </div>
      </form>
      <div className="patient-admin-actions">
        <form action={reviewAISuggestionForPatientAction.bind(null, patientId)}><input name="suggestionId" type="hidden" value={suggestion.id} /><input name="status" type="hidden" value="ACCEPTED_UNCHANGED" /><Button type="submit" variant="secondary">Aceptar sin cambios</Button></form>
        <form action={reviewAISuggestionForPatientAction.bind(null, patientId)}><input name="suggestionId" type="hidden" value={suggestion.id} /><input name="status" type="hidden" value="REJECTED" /><Button type="submit" variant="ghost">Rechazar</Button></form>
      </div>
      {allowCopy ? <button className="ui-button ui-button-secondary" type="button"><Copy size={16} /> Copiar visual</button> : null}
    </div>
  );
}

export function AISuggestionDrawer({ patientId, suggestions, regenerateAction }: { patientId: string; suggestions: AISuggestionView[]; regenerateAction?: ReactNode }) {
  return (
    <Card className="ai-copilot-card">
      <div className="section-header">
        <div>
          <p className="ui-eyebrow">Copilot clinico</p>
          <h2>Sugerencias IA</h2>
        </div>
        <Bot size={20} />
      </div>
      {regenerateAction ? <div className="patient-admin-actions">{regenerateAction}<span className="quick-action-disabled"><RefreshCw size={15} /> Regenerar disponible al solicitar nuevamente</span></div> : null}
      <div className="grid" style={{ marginTop: 12 }}>
        {suggestions.length ? suggestions.map((suggestion) => (
          <div className="grid" key={suggestion.id}>
            <AISuggestionPreview suggestion={suggestion} />
            <AIApprovalActions patientId={patientId} suggestion={suggestion} />
            <div className="patient-admin-actions">
              <form action={feedbackAISuggestionAction.bind(null, patientId)}><input name="suggestionId" type="hidden" value={suggestion.id} /><input name="usefulness" type="hidden" value="useful" /><Button size="sm" variant="ghost" type="submit">Util</Button></form>
              <form action={feedbackAISuggestionAction.bind(null, patientId)}><input name="suggestionId" type="hidden" value={suggestion.id} /><input name="usefulness" type="hidden" value="not_useful" /><Button size="sm" variant="ghost" type="submit">No util</Button></form>
              {suggestion.usefulness ? <Badge>{suggestion.usefulness}</Badge> : null}
            </div>
          </div>
        )) : <AIUnavailableState message="Aun no hay sugerencias generadas para esta seccion." />}
      </div>
    </Card>
  );
}

function capabilityLabel(capability: AICapabilityKey) {
  const labels: Record<AICapabilityKey, string> = {
    CLINICAL_SUMMARY: "Resumen de historia clinica",
    EVOLUTION_DRAFT: "Borrador de evolucion",
    TREATMENT_EXPLANATION: "Explicacion de tratamiento",
    DAILY_OPERATIONAL_SUMMARY: "Resumen operativo del dia",
    DOCUMENT_DRAFT: "Borrador de documento"
  };
  return labels[capability];
}

function statusLabel(status: AISuggestionStatus | "UNAVAILABLE") {
  const labels: Record<string, string> = {
    SUGGESTED: "Sugerida",
    ACCEPTED_UNCHANGED: "Aceptada",
    ACCEPTED_MODIFIED: "Aceptada modificada",
    REJECTED: "Rechazada",
    UNAVAILABLE: "No disponible"
  };
  return labels[status] ?? status;
}
