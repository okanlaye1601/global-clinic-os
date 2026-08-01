import Link from "next/link";
import { Bot, Send } from "lucide-react";
import { DentalSurface, DiscountType, TreatmentPlanStatus, TreatmentProcedureStatus } from "@prisma/client";
import type { AISuggestionView } from "@/modules/ai/presentation/ai-suggestion-components";
import { AISuggestionDrawer } from "@/modules/ai/presentation/ai-suggestion-components";
import { generateTreatmentExplanationAction, shareTreatmentExplanationAction } from "@/modules/ai/api/actions";
import { addTreatmentProcedureAction, changeTreatmentPlanStatusAction, changeTreatmentProcedureStatusAction, createTreatmentPlanAction, updateTreatmentPlanAction } from "@/modules/treatments/api/actions";
import { Badge, Card, EmptyState } from "@/shared/ui/components";

type TreatmentProcedureView = {
  id: string;
  name: string;
  toothNumber: number | null;
  surface: DentalSurface | null;
  total: unknown;
  status: TreatmentProcedureStatus;
  _count?: { informedConsents: number };
};

type TreatmentPlanView = {
  id: string;
  name: string;
  description: string | null;
  diagnosis: string | null;
  notes: string | null;
  professionalId: string | null;
  professional: { name: string } | null;
  status: TreatmentPlanStatus;
  procedures: TreatmentProcedureView[];
  _count?: { clinicalDocuments: number; informedConsents: number };
};

export function TreatmentPlanCard({ plan, patientId }: { plan: TreatmentPlanView; patientId: string }) {
  const total = plan.procedures.reduce((sum, procedure) => sum + Number(procedure.total), 0);
  const completed = plan.procedures.filter((procedure) => procedure.status === "COMPLETED").length;
  const progress = plan.procedures.length ? Math.round((completed / plan.procedures.length) * 100) : 0;
  return (
    <Card className="info-card">
      <div className="section-header">
        <div>
          <h2>{plan.name}</h2>
          <p className="muted">{plan.professional?.name ?? "Sin profesional asignado"}</p>
        </div>
        <Badge>{planStatusLabel(plan.status)}</Badge>
      </div>
      <p>{plan.description ?? "Plan clinico sin descripcion adicional."}</p>
      <p className="muted">{plan._count?.clinicalDocuments ?? 0} documentos - {plan._count?.informedConsents ?? 0} consentimientos</p>
      <div className="treatment-progress"><span style={{ width: `${progress}%` }} /></div>
      <p className="muted">{progress}% completado - Total estimado ${total.toLocaleString("es-AR")}</p>
      <Link href={`/patients/${patientId}/treatments/${plan.id}`}>Abrir plan</Link>
    </Card>
  );
}

export function NewTreatmentPlanForm({ patientId, professionals }: { patientId: string; professionals: Array<{ id: string; name: string }> }) {
  return (
    <Card>
      <h2>Nuevo plan</h2>
      <form className="form" action={createTreatmentPlanAction.bind(null, patientId)}>
        <input name="name" placeholder="Nombre del plan" required />
        <textarea name="diagnosis" placeholder="Diagnostico" />
        <textarea name="description" placeholder="Descripcion clinica" />
        <select name="professionalId" defaultValue="">
          <option value="">Profesional responsable</option>
          {professionals.map((professional) => <option key={professional.id} value={professional.id}>{professional.name}</option>)}
        </select>
        <textarea name="notes" placeholder="Notas internas" />
        <button className="ui-button ui-button-primary" type="submit">Crear plan</button>
      </form>
    </Card>
  );
}

export function TreatmentPlanDetail({ plan, patientId, professionals, aiSuggestions = [] }: { plan: TreatmentPlanView; patientId: string; professionals: Array<{ id: string; name: string }>; aiSuggestions?: AISuggestionView[] }) {
  const total = plan.procedures.reduce((sum, procedure) => sum + Number(procedure.total), 0);
  const completed = plan.procedures.filter((procedure) => procedure.status === "COMPLETED").length;
  const progress = plan.procedures.length ? Math.round((completed / plan.procedures.length) * 100) : 0;
  return (
    <div className="grid">
      <AISuggestionDrawer
        patientId={patientId}
        suggestions={aiSuggestions}
        regenerateAction={<form action={generateTreatmentExplanationAction.bind(null, patientId, plan.id)}><button className="ui-button ui-button-secondary" type="submit"><Bot size={16} /> Explicar al paciente</button></form>}
      />
      {aiSuggestions.filter((suggestion) => ["ACCEPTED_UNCHANGED", "ACCEPTED_MODIFIED"].includes(suggestion.status)).map((suggestion) => (
        <Card key={`share-${suggestion.id}`}>
          <div className="section-header">
            <div>
              <h2>Publicacion en portal</h2>
              <p className="muted">{suggestion.sharedWithPatient ? "Ya visible para el paciente" : "Aprobada, pendiente de compartir"}</p>
            </div>
            <form action={shareTreatmentExplanationAction.bind(null, patientId, plan.id)}>
              <input name="suggestionId" type="hidden" value={suggestion.id} />
              <button className="ui-button ui-button-secondary" disabled={suggestion.sharedWithPatient} type="submit"><Send size={16} /> Compartir en portal</button>
            </form>
          </div>
        </Card>
      ))}
      <Card>
        <div className="section-header">
          <div>
            <h2>{plan.name}</h2>
            <p className="muted">{plan.professional?.name ?? "Sin profesional"} - ${total.toLocaleString("es-AR")} - {progress}%</p>
          </div>
          <Badge>{planStatusLabel(plan.status)}</Badge>
        </div>
        <form className="form" action={updateTreatmentPlanAction.bind(null, patientId, plan.id)}>
          <input name="name" defaultValue={plan.name} />
          <textarea name="diagnosis" defaultValue={plan.diagnosis ?? ""} />
          <textarea name="description" defaultValue={plan.description ?? ""} />
          <select name="professionalId" defaultValue={plan.professionalId ?? ""}>
            <option value="">Sin profesional</option>
            {professionals.map((professional) => <option key={professional.id} value={professional.id}>{professional.name}</option>)}
          </select>
          <textarea name="notes" defaultValue={plan.notes ?? ""} />
          <button className="ui-button ui-button-secondary" type="submit">Guardar plan</button>
        </form>
        <form className="patient-admin-actions" action={changeTreatmentPlanStatusAction.bind(null, patientId, plan.id)}>
          <select name="status" defaultValue={plan.status}>{Object.values(TreatmentPlanStatus).map((status) => <option key={status} value={status}>{planStatusLabel(status)}</option>)}</select>
          <button className="ui-button ui-button-secondary" type="submit">Cambiar estado</button>
        </form>
      </Card>
      <Card>
        <h2>Agregar procedimiento</h2>
        <form className="form" action={addTreatmentProcedureAction.bind(null, patientId, plan.id)}>
          <input name="name" placeholder="Nombre del procedimiento" required />
          <input name="internalCode" placeholder="Codigo interno" />
          <textarea name="description" placeholder="Descripcion" />
          <div className="grid grid-2">
            <input name="toothNumber" type="number" placeholder="Pieza" />
            <select name="surface" defaultValue="">
              <option value="">Cara</option>
              {Object.values(DentalSurface).map((surface) => <option key={surface} value={surface}>{surfaceLabel(surface)}</option>)}
            </select>
          </div>
          <div className="grid grid-2">
            <input name="quantity" type="number" step="0.01" min="0.01" defaultValue="1" />
            <input name="unitPrice" type="number" step="0.01" min="0" placeholder="Precio unitario" />
          </div>
          <div className="grid grid-2">
            <select name="discountType" defaultValue="NONE">{Object.values(DiscountType).map((type) => <option key={type} value={type}>{discountLabel(type)}</option>)}</select>
            <input name="discountValue" type="number" step="0.01" min="0" defaultValue="0" />
          </div>
          <select name="professionalId" defaultValue="">
            <option value="">Profesional</option>
            {professionals.map((professional) => <option key={professional.id} value={professional.id}>{professional.name}</option>)}
          </select>
          <input name="estimatedDate" type="date" />
          <textarea name="notes" placeholder="Notas" />
          <button className="ui-button ui-button-primary" type="submit">Agregar procedimiento</button>
        </form>
      </Card>
      <Card>
        <h2>Procedimientos</h2>
        {plan.procedures.length ? plan.procedures.map((procedure) => (
          <div className="treatment-procedure" key={procedure.id}>
            <div>
              <strong>{procedure.name}</strong>
              <p className="muted">Pieza {procedure.toothNumber ?? "-"} - {procedure.surface ? surfaceLabel(procedure.surface) : "Sin cara"} - ${Number(procedure.total).toLocaleString("es-AR")}</p>
              {procedure._count?.informedConsents ? <p className="muted">Consentimiento asociado</p> : null}
            </div>
            <form action={changeTreatmentProcedureStatusAction.bind(null, patientId, plan.id, procedure.id)}>
              <select name="status" defaultValue={procedure.status}>{Object.values(TreatmentProcedureStatus).map((status) => <option key={status} value={status}>{procedureStatusLabel(status)}</option>)}</select>
              <button className="ui-button ui-button-secondary ui-button-sm" type="submit">Actualizar</button>
            </form>
          </div>
        )) : <EmptyState title="Todavia no hay procedimientos" description="Agrega el primero para organizar el plan clinico." />}
      </Card>
    </div>
  );
}

function planStatusLabel(status: TreatmentPlanStatus) {
  return ({
    DRAFT: "Borrador",
    PROPOSED: "Propuesto",
    ACTIVE: "Activo",
    ACCEPTED: "Aceptado",
    IN_PROGRESS: "En curso",
    PAUSED: "Pausado",
    COMPLETED: "Completado",
    CANCELLED: "Cancelado"
  } as Record<string, string>)[status] ?? status;
}

function procedureStatusLabel(status: TreatmentProcedureStatus) {
  return ({
    PENDING: "Pendiente",
    PLANNED: "Planificado",
    SCHEDULED: "Programado",
    IN_PROGRESS: "En curso",
    COMPLETED: "Completado",
    CANCELLED: "Cancelado"
  } as Record<string, string>)[status] ?? status;
}

function surfaceLabel(surface: DentalSurface) {
  return {
    VESTIBULAR: "Vestibular",
    LINGUAL_PALATAL: "Lingual / palatina",
    MESIAL: "Mesial",
    DISTAL: "Distal",
    OCCLUSAL_INCISAL: "Oclusal / incisal"
  }[surface];
}

function discountLabel(type: DiscountType) {
  return ({
    NONE: "Sin descuento",
    PERCENT: "Porcentaje",
    PERCENTAGE: "Porcentaje",
    FIXED: "Monto fijo"
  } as Record<string, string>)[type] ?? type;
}
