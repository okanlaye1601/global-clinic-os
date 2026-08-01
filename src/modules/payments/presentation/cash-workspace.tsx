import { CashMovementType, CashSessionStatus } from "@prisma/client";
import { closeCashSessionAction, createCashMovementAction, openCashSessionAction } from "@/modules/payments/api/actions";
import { Badge, Card, EmptyState } from "@/shared/ui/components";

type CashSessionView = {
  id: string;
  status: CashSessionStatus;
  openingAmount: unknown;
  closingAmount: unknown | null;
  expectedAmount: unknown | null;
  difference: unknown | null;
  openedAt: Date;
  openedBy: { name: string };
  closedBy: { name: string } | null;
  payments: Array<{ id: string; amount: unknown; currency: string; paidAt: Date; patient: { firstName: string; lastName: string }; paymentMethod: { name: string } }>;
  movements: Array<{ id: string; type: CashMovementType; amount: unknown; description: string; createdAt: Date; createdBy: { name: string } }>;
};

export function CashWorkspace({ session }: { session: CashSessionView | null }) {
  if (!session) {
    return (
      <section className="dashboard-grid">
        <Card>
          <h2>No hay caja abierta</h2>
          <EmptyState title="Abre una caja para comenzar a registrar movimientos en efectivo" description="Los pagos por tarjeta o transferencia pueden registrarse sin afectar caja fisica." />
        </Card>
        <OpenCashForm />
      </section>
    );
  }

  const cashPayments = session.payments.reduce((sum, payment) => sum + Number(payment.amount), 0);
  const income = movementAmount(session.movements, "INCOME");
  const expense = movementAmount(session.movements, "EXPENSE");
  const adjustment = movementAmount(session.movements, "ADJUSTMENT");
  const expected = Number(session.openingAmount) + cashPayments + income - expense + adjustment;

  return (
    <div className="grid">
      <Card>
        <div className="section-header">
          <div>
            <p className="ui-eyebrow">Caja diaria</p>
            <h1>Caja {session.status === "OPEN" ? "abierta" : "cerrada"}</h1>
            <p className="muted">Responsable: {session.openedBy.name}</p>
          </div>
          <Badge>{session.status}</Badge>
        </div>
        <div className="payment-summary-grid">
          <Summary label="Monto inicial" value={money(session.openingAmount)} />
          <Summary label="Ingresos del dia" value={money(cashPayments + income)} />
          <Summary label="Egresos manuales" value={money(expense)} />
          <Summary label="Efectivo esperado" value={money(session.expectedAmount ?? expected)} />
        </div>
      </Card>
      <section className="dashboard-grid">
        <Card>
          <h2>Movimientos</h2>
          {session.movements.length || session.payments.length ? (
            <div className="grid">
              {session.payments.map((payment) => (
                <div className="statement-row" key={payment.id}>
                  <strong>Pago paciente</strong>
                  <span>{payment.patient.firstName} {payment.patient.lastName}</span>
                  <b>{money(payment.amount)}</b>
                </div>
              ))}
              {session.movements.map((movement) => (
                <div className="statement-row" key={movement.id}>
                  <strong>{movement.type}</strong>
                  <span>{movement.description}</span>
                  <b>{money(movement.amount)}</b>
                </div>
              ))}
            </div>
          ) : <EmptyState title="Todavia no hay movimientos" description="Los pagos en efectivo y movimientos manuales apareceran aqui." />}
        </Card>
        <div className="grid">
          <CashMovementForm sessionId={session.id} disabled={session.status === "CLOSED"} />
          <CloseCashForm sessionId={session.id} disabled={session.status === "CLOSED"} expected={expected} />
        </div>
      </section>
    </div>
  );
}

function OpenCashForm() {
  return (
    <Card>
      <h2>Abrir caja</h2>
      <form className="form" action={openCashSessionAction}>
        <input name="openingAmount" type="number" min="0" step="0.01" defaultValue="0" />
        <textarea name="notes" placeholder="Notas de apertura" />
        <button className="ui-button ui-button-primary" type="submit">Abrir caja</button>
      </form>
    </Card>
  );
}

function CashMovementForm({ sessionId, disabled }: { sessionId: string; disabled: boolean }) {
  return (
    <Card>
      <h2>Movimiento manual</h2>
      <form className="form" action={createCashMovementAction.bind(null, sessionId)}>
        <select name="type" defaultValue="INCOME" disabled={disabled}>
          {Object.values(CashMovementType).map((type) => <option key={type} value={type}>{type}</option>)}
        </select>
        <input name="amount" type="number" min="0.01" step="0.01" placeholder="Monto" disabled={disabled} />
        <textarea name="description" placeholder="Descripcion" disabled={disabled} />
        <button className="ui-button ui-button-secondary" disabled={disabled} type="submit">Registrar movimiento</button>
      </form>
    </Card>
  );
}

function CloseCashForm({ sessionId, expected, disabled }: { sessionId: string; expected: number; disabled: boolean }) {
  return (
    <Card>
      <h2>Cerrar caja</h2>
      <form className="form" action={closeCashSessionAction.bind(null, sessionId)}>
        <p className="muted">Efectivo esperado: {money(expected)}</p>
        <input name="closingAmount" type="number" min="0" step="0.01" placeholder="Efectivo contado" disabled={disabled} />
        <textarea name="notes" placeholder="Notas de cierre" disabled={disabled} />
        <button className="ui-button ui-button-primary" disabled={disabled} type="submit">Cerrar caja</button>
      </form>
    </Card>
  );
}

function Summary({ label, value }: { label: string; value: string }) {
  return <div><span>{label}</span><strong>{value}</strong></div>;
}

function movementAmount(movements: CashSessionView["movements"], type: CashMovementType) {
  return movements.filter((movement) => movement.type === type).reduce((sum, movement) => sum + Number(movement.amount), 0);
}

function money(value: unknown) {
  return Number(value).toLocaleString("es-AR", { style: "currency", currency: "ARS" });
}
