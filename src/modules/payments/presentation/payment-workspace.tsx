import Link from "next/link";
import { CashSessionStatus, PaymentMethodType, PaymentStatus } from "@prisma/client";
import { cancelPaymentAction, createPaymentAction, paymentReceiptAction } from "@/modules/payments/api/actions";
import { Badge, Card, EmptyState } from "@/shared/ui/components";

type AccountStatement = {
  totalPaid: number;
  totalBalance: number;
  lastPayment: PaymentView | null;
  commitments: Array<{ budget: BudgetView; total: number; paid: number; balance: number; status: string }>;
  payments: PaymentView[];
};

type BudgetView = { id: string; budgetNumber: string; version: number; title: string; currency: string };
type PaymentMethodView = { id: string; name: string; type: PaymentMethodType; requiresReference: boolean };
type CashSessionView = { id: string; status: CashSessionStatus } | null;

type PaymentView = {
  id: string;
  amount: unknown;
  currency: string;
  receiptNumber: string;
  reference: string | null;
  notes: string | null;
  status: PaymentStatus;
  paidAt: Date;
  createdBy: { name: string };
  paymentMethod: { name: string; type: PaymentMethodType };
  budget: BudgetView | null;
  patient: { id: string; firstName: string; lastName: string; documentType: string; documentNumber: string };
};

export function PaymentWorkspace({ patientId, statement, methods, currentCashSession }: { patientId: string; statement: AccountStatement; methods: PaymentMethodView[]; currentCashSession: CashSessionView }) {
  return (
    <section className="dashboard-grid">
      <div className="grid">
        <Card>
          <div className="payment-summary-grid">
            <Summary label="Saldo total" value={money(statement.totalBalance, "ARS")} />
            <Summary label="Total pagado" value={money(statement.totalPaid, "ARS")} />
            <Summary label="Ultimo pago" value={statement.lastPayment ? money(statement.lastPayment.amount, statement.lastPayment.currency) : "Sin pagos"} />
            <Summary label="Caja" value={currentCashSession ? "Abierta" : "Sin caja abierta"} />
          </div>
        </Card>
        <Card>
          <h2>Pagos recientes</h2>
          {statement.payments.length ? statement.payments.map((payment) => <PaymentCard key={payment.id} patientId={patientId} payment={payment} />) : (
            <EmptyState title="Todavia no se registraron pagos" description="Registra el primer pago del paciente cuando exista un concepto confirmado." />
          )}
        </Card>
      </div>
      <div className="grid">
        <PaymentForm patientId={patientId} statement={statement} methods={methods} />
        <Card>
          <h2>Saldos pendientes</h2>
          {statement.commitments.filter((item) => item.balance > 0).length ? statement.commitments.filter((item) => item.balance > 0).map((item) => (
            <div className="statement-row" key={item.budget.id}>
              <div>
                <strong>{item.budget.budgetNumber} V{item.budget.version}</strong>
                <p className="muted">{item.budget.title}</p>
              </div>
              <Badge>{budgetStatusLabel(item.status)}</Badge>
              <b>{money(item.balance, item.budget.currency)}</b>
            </div>
          )) : <EmptyState title="Sin saldos pendientes" description="Los presupuestos aceptados de este paciente estan al dia." />}
        </Card>
      </div>
    </section>
  );
}

export function PaymentForm({ patientId, statement, methods }: { patientId: string; statement: AccountStatement; methods: PaymentMethodView[] }) {
  const firstPending = statement.commitments.find((item) => item.balance > 0);
  return (
    <Card>
      <h2>Registrar pago</h2>
      <form className="form" action={createPaymentAction.bind(null, patientId)}>
        <select name="budgetId" defaultValue={firstPending?.budget.id ?? ""}>
          <option value="">Consulta u otro concepto</option>
          {statement.commitments.filter((item) => item.balance > 0).map((item) => (
            <option key={item.budget.id} value={item.budget.id}>{item.budget.budgetNumber} V{item.budget.version} - saldo {money(item.balance, item.budget.currency)}</option>
          ))}
        </select>
        <div className="grid grid-2">
          <input name="amount" type="number" min="0.01" step="0.01" defaultValue={firstPending?.balance ?? ""} placeholder="Monto" required />
          <input name="currency" defaultValue={firstPending?.budget.currency ?? "ARS"} maxLength={3} />
        </div>
        <select name="paymentMethodId" required defaultValue="">
          <option value="">Metodo de pago</option>
          {methods.map((method) => <option key={method.id} value={method.id}>{method.name}{method.requiresReference ? " - requiere referencia" : ""}</option>)}
        </select>
        <input name="reference" placeholder="Referencia" />
        <input name="paidAt" type="date" defaultValue={new Date().toISOString().slice(0, 10)} />
        <textarea name="notes" placeholder="Observaciones" />
        <button className="ui-button ui-button-primary" type="submit">Registrar pago</button>
      </form>
    </Card>
  );
}

export function PaymentCard({ payment, patientId }: { payment: PaymentView; patientId: string }) {
  return (
    <div className="payment-card">
      <div>
        <strong>{payment.receiptNumber}</strong>
        <p className="muted">{payment.paymentMethod.name} - {payment.budget ? `${payment.budget.budgetNumber} V${payment.budget.version}` : "Concepto libre"}</p>
      </div>
      <Badge>{paymentStatusLabel(payment.status)}</Badge>
      <b>{money(payment.amount, payment.currency)}</b>
      <form action={paymentReceiptAction.bind(null, patientId, payment.id)}>
        <button className="ui-button ui-button-secondary ui-button-sm" type="submit">Recibo</button>
      </form>
      <form action={cancelPaymentAction.bind(null, patientId, payment.id)}>
        <input name="reason" placeholder="Motivo de anulacion" required minLength={5} />
        <button className="ui-button ui-button-secondary ui-button-sm" disabled={payment.status === "CANCELLED"} type="submit">Anular</button>
      </form>
    </div>
  );
}

export function ReceiptView({ payment }: { payment: PaymentView }) {
  return (
    <main className="receipt-print">
      <header>
        <div className="budget-logo">Global Clinic OS</div>
        <div>
          <h1>Recibo {payment.receiptNumber}</h1>
          <p>{payment.paidAt.toLocaleDateString("es-AR", { timeZone: "America/Buenos_Aires" })}</p>
        </div>
      </header>
      <section>
        <p><strong>Paciente:</strong> {payment.patient.firstName} {payment.patient.lastName} - {payment.patient.documentType} {payment.patient.documentNumber}</p>
        <p><strong>Monto:</strong> {money(payment.amount, payment.currency)}</p>
        <p><strong>Metodo:</strong> {payment.paymentMethod.name}</p>
        <p><strong>Referencia:</strong> {payment.reference ?? "Sin referencia"}</p>
        <p><strong>Concepto:</strong> {payment.budget ? `${payment.budget.budgetNumber} V${payment.budget.version}` : "Consulta u otro concepto"}</p>
        <p><strong>Registrado por:</strong> {payment.createdBy.name}</p>
        <p><strong>Estado:</strong> {paymentStatusLabel(payment.status)}</p>
      </section>
      <footer>
        <p>{payment.notes ?? "Recibo operativo. No constituye factura fiscal."}</p>
        <Link href={`/patients/${payment.patient.id}/payments`}>Volver a pagos</Link>
      </footer>
    </main>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return <div><span>{label}</span><strong>{value}</strong></div>;
}

function money(value: unknown, currency: string) {
  return Number(value).toLocaleString("es-AR", { style: "currency", currency });
}

function paymentStatusLabel(status: PaymentStatus) {
  return {
    COMPLETED: "Completado",
    CANCELLED: "Anulado"
  }[status];
}

function budgetStatusLabel(status: string) {
  return ({
    DRAFT: "Borrador",
    SENT: "Enviado",
    ACCEPTED: "Aceptado",
    PARTIALLY_ACCEPTED: "Aceptado parcialmente",
    REJECTED: "Rechazado",
    EXPIRED: "Expirado"
  } as Record<string, string>)[status] ?? status;
}
