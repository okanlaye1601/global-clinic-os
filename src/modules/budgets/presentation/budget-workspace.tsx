import Link from "next/link";
import { BudgetItemStatus, BudgetStatus } from "@prisma/client";
import {
  acceptBudgetAction,
  expireBudgetAction,
  generateBudgetFromTreatmentPlanAction,
  registerBudgetPdfGeneratedAction,
  rejectBudgetAction,
  sendBudgetAction,
  updateBudgetTermsAction
} from "@/modules/budgets/api/actions";
import { formatBudgetVersionLabel } from "@/modules/budgets/domain/budget";
import { Badge, Card, EmptyState } from "@/shared/ui/components";

type BudgetItemView = {
  id: string;
  description: string;
  quantity: unknown;
  unitPrice: unknown;
  discount: unknown;
  total: unknown;
  status: BudgetItemStatus;
  treatmentProcedure: { name: string; toothNumber: number | null; professional: { name: string } | null };
};

type BudgetView = {
  id: string;
  budgetNumber: string;
  version: number;
  title: string;
  notes: string | null;
  subtotal: unknown;
  discount: unknown;
  tax: unknown;
  total: unknown;
  currency: string;
  status: BudgetStatus;
  expiresAt: Date;
  createdAt: Date;
  acceptedAt: Date | null;
  rejectedAt: Date | null;
  pdfGeneratedAt: Date | null;
  patient: { firstName: string; lastName: string; documentType: string; documentNumber: string };
  treatmentPlan: { id: string; name: string; professional: { name: string } | null };
  createdBy: { name: string };
  items: BudgetItemView[];
};

type TreatmentPlanOption = {
  id: string;
  name: string;
  status: string;
  procedures: Array<{ id: string }>;
};

export function BudgetWorkspace({ patientId, budgets, treatmentPlans }: { patientId: string; budgets: BudgetView[]; treatmentPlans: TreatmentPlanOption[] }) {
  const groups = [
    { label: "Activos", items: budgets.filter((budget) => ["DRAFT", "SENT"].includes(budget.status)) },
    { label: "Aceptados", items: budgets.filter((budget) => ["ACCEPTED", "PARTIALLY_ACCEPTED"].includes(budget.status)) },
    { label: "Pendientes", items: budgets.filter((budget) => budget.status === "SENT") },
    { label: "Rechazados", items: budgets.filter((budget) => budget.status === "REJECTED") },
    { label: "Expirados", items: budgets.filter((budget) => budget.status === "EXPIRED") }
  ];

  return (
    <section className="dashboard-grid">
      <Card>
        <h2>Presupuestos</h2>
        {budgets.length ? (
          <div className="grid">
            {groups.map((group) => (
              <div className="budget-group" key={group.label}>
                <div className="section-header">
                  <h3>{group.label}</h3>
                  <Badge>{group.items.length}</Badge>
                </div>
                {group.items.length ? group.items.map((budget) => <BudgetCard budget={budget} key={budget.id} patientId={patientId} />) : <p className="muted">Sin registros.</p>}
              </div>
            ))}
          </div>
        ) : <EmptyState title="Todavia no hay presupuestos" description="Genera el primero desde un plan de tratamiento existente." />}
      </Card>
      <GenerateBudgetForm patientId={patientId} treatmentPlans={treatmentPlans} />
    </section>
  );
}

export function GenerateBudgetForm({ patientId, treatmentPlans }: { patientId: string; treatmentPlans: TreatmentPlanOption[] }) {
  const defaultExpiresAt = new Date();
  defaultExpiresAt.setDate(defaultExpiresAt.getDate() + 15);
  return (
    <Card>
      <h2>Nuevo presupuesto</h2>
      {treatmentPlans.length ? (
        <form className="form" action={generateBudgetFromTreatmentPlanAction.bind(null, patientId)}>
          <select name="treatmentPlanId" required defaultValue="">
            <option value="">Generar desde tratamiento</option>
            {treatmentPlans.map((plan) => (
              <option disabled={!plan.procedures.length} key={plan.id} value={plan.id}>
                {plan.name} - {plan.status} - {plan.procedures.length} proc.
              </option>
            ))}
          </select>
          <textarea name="notes" placeholder="Observaciones comerciales y condiciones" />
          <div className="grid grid-2">
            <input name="discount" type="number" min="0" step="0.01" defaultValue="0" placeholder="Descuento" />
            <input name="tax" type="number" min="0" step="0.01" defaultValue="0" placeholder="Impuestos" />
          </div>
          <input name="expiresAt" type="date" defaultValue={defaultExpiresAt.toISOString().slice(0, 10)} required />
          <button className="ui-button ui-button-primary" type="submit">Generar presupuesto</button>
        </form>
      ) : (
        <EmptyState title="No hay tratamientos disponibles" description="Primero crea un plan con procedimientos; el presupuesto se genera desde ahi." />
      )}
    </Card>
  );
}

export function BudgetCard({ budget, patientId }: { budget: BudgetView; patientId: string }) {
  return (
    <Link className="budget-card" href={`/patients/${patientId}/budgets/${budget.id}`}>
      <div>
        <strong>{formatBudgetVersionLabel(budget.budgetNumber, budget.version)}</strong>
        <p className="muted">{budget.title}</p>
      </div>
      <Badge>{budget.status}</Badge>
      <span>{money(budget.total, budget.currency)}</span>
    </Link>
  );
}

export function BudgetDetail({ budget, patientId }: { budget: BudgetView; patientId: string }) {
  const closed = ["ACCEPTED", "PARTIALLY_ACCEPTED", "REJECTED", "EXPIRED"].includes(budget.status);
  return (
    <div className="grid">
      <Card>
        <div className="section-header">
          <div>
            <p className="ui-eyebrow">Presupuesto</p>
            <h2>{formatBudgetVersionLabel(budget.budgetNumber, budget.version)}</h2>
            <p className="muted">{budget.patient.firstName} {budget.patient.lastName} - {budget.treatmentPlan.professional?.name ?? "Sin profesional asignado"}</p>
          </div>
          <Badge>{budget.status}</Badge>
        </div>
        <div className="budget-summary">
          <Summary label="Subtotal" value={money(budget.subtotal, budget.currency)} />
          <Summary label="Descuentos" value={money(budget.discount, budget.currency)} />
          <Summary label="Impuestos" value={money(budget.tax, budget.currency)} />
          <Summary label="Total" value={money(budget.total, budget.currency)} strong />
        </div>
        <p className="muted">Vigente hasta {budget.expiresAt.toLocaleDateString("es-AR", { timeZone: "America/Buenos_Aires" })}</p>
      </Card>

      <Card>
        <h2>Editar condiciones</h2>
        {closed ? <EmptyState title="Presupuesto cerrado" description="No se puede editar un presupuesto aceptado, rechazado o expirado." /> : (
          <form className="form" action={updateBudgetTermsAction.bind(null, patientId, budget.id)}>
            <textarea name="notes" defaultValue={budget.notes ?? ""} placeholder="Observaciones y condiciones" />
            <div className="grid grid-2">
              <input name="discount" type="number" min="0" step="0.01" defaultValue={Number(budget.discount)} />
              <input name="tax" type="number" min="0" step="0.01" defaultValue={Number(budget.tax)} />
            </div>
            <input name="expiresAt" type="date" defaultValue={budget.expiresAt.toISOString().slice(0, 10)} required />
            <button className="ui-button ui-button-secondary" type="submit">Guardar condiciones</button>
          </form>
        )}
      </Card>

      <Card>
        <div className="section-header">
          <h2>Procedimientos</h2>
          <Badge>{budget.items.length}</Badge>
        </div>
        <form className="grid" action={acceptBudgetAction.bind(null, patientId, budget.id)}>
          {budget.items.map((item) => (
            <label className="budget-item" key={item.id}>
              <input disabled={closed} type="checkbox" name="acceptedItemIds" value={item.id} defaultChecked={item.status !== "REJECTED"} />
              <span>
                <strong>{item.description}</strong>
                <small>Pieza {item.treatmentProcedure.toothNumber ?? "-"} - {item.treatmentProcedure.professional?.name ?? "Sin profesional"} - {item.status}</small>
              </span>
              <b>{money(item.total, budget.currency)}</b>
            </label>
          ))}
          <button className="ui-button ui-button-primary" disabled={closed} type="submit">Aceptar seleccion</button>
        </form>
      </Card>

      <Card>
        <h2>Acciones</h2>
        <div className="patient-admin-actions">
          <form action={sendBudgetAction.bind(null, patientId, budget.id)}>
            <button className="ui-button ui-button-secondary" disabled={closed || budget.status === "SENT"} type="submit">Enviar</button>
          </form>
          <form action={rejectBudgetAction.bind(null, patientId, budget.id)}>
            <button className="ui-button ui-button-secondary" disabled={closed} type="submit">Rechazar</button>
          </form>
          <form action={expireBudgetAction.bind(null, patientId, budget.id)}>
            <button className="ui-button ui-button-secondary" disabled={closed} type="submit">Marcar expirado</button>
          </form>
          <form action={registerBudgetPdfGeneratedAction.bind(null, patientId, budget.id)}>
            <button className="ui-button ui-button-secondary" type="submit">Ver PDF</button>
          </form>
        </div>
      </Card>
    </div>
  );
}

export function BudgetPrintable({ budget }: { budget: BudgetView }) {
  return (
    <main className="budget-print">
      <header>
        <div className="budget-logo">Global Clinic OS</div>
        <div>
          <h1>{formatBudgetVersionLabel(budget.budgetNumber, budget.version)}</h1>
          <p>{budget.createdAt.toLocaleDateString("es-AR", { timeZone: "America/Buenos_Aires" })}</p>
        </div>
      </header>
      <section>
        <strong>Paciente</strong>
        <p>{budget.patient.firstName} {budget.patient.lastName} - {budget.patient.documentType} {budget.patient.documentNumber}</p>
        <strong>Profesional</strong>
        <p>{budget.treatmentPlan.professional?.name ?? "Sin profesional asignado"}</p>
      </section>
      <section>
        {budget.items.map((item) => (
          <div className="budget-print-row" key={item.id}>
            <span>{item.description}</span>
            <span>{money(item.total, budget.currency)}</span>
          </div>
        ))}
      </section>
      <footer>
        <p>{budget.notes ?? "Validez sujeta a evaluacion clinica y vigencia indicada."}</p>
        <h2>Total {money(budget.total, budget.currency)}</h2>
      </footer>
    </main>
  );
}

function Summary({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return <div><span>{label}</span>{strong ? <strong>{value}</strong> : <b>{value}</b>}</div>;
}

function money(value: unknown, currency: string) {
  return Number(value).toLocaleString("es-AR", { style: "currency", currency });
}
