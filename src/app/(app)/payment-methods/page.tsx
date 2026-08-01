import { PaymentMethodType } from "@prisma/client";
import { redirect } from "next/navigation";
import { createPaymentMethodAction, deactivatePaymentMethodAction, updatePaymentMethodAction } from "@/modules/payments/api/actions";
import { listPaymentMethods } from "@/modules/payments/application/payment-method-service";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { AccessDeniedError } from "@/shared/errors/app-error";
import { auditAccessDenied } from "@/shared/rbac/audit-denial";
import { Badge, Card, PageHeader } from "@/shared/ui/components";

export default async function PaymentMethodsPage() {
  const { session, tenant } = await requireAuthenticatedContext();
  let methods;
  try {
    methods = await listPaymentMethods(tenant, true);
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      await auditAccessDenied(session, tenant, "paymentMethods", error.message);
      redirect("/access-denied");
    }
    throw error;
  }

  return (
    <div className="grid">
      <PageHeader eyebrow="Configuracion" title="Metodos de pago" description="Configura opciones operativas sin facturacion fiscal." />
      <section className="dashboard-grid">
        <Card>
          <h2>Crear metodo</h2>
          <form className="form" action={createPaymentMethodAction}>
            <input name="name" placeholder="Nombre" required />
            <select name="type" defaultValue="CASH">
              {Object.values(PaymentMethodType).map((type) => <option key={type} value={type}>{type}</option>)}
            </select>
            <label className="checkbox-row"><input name="requiresReference" type="checkbox" /> Exige referencia</label>
            <button className="ui-button ui-button-primary" type="submit">Crear metodo</button>
          </form>
        </Card>
        <Card>
          <h2>Metodos existentes</h2>
          <div className="grid">
            {methods.map((method) => (
              <form className="payment-method-row" action={updatePaymentMethodAction.bind(null, method.id)} key={method.id}>
                <input name="name" defaultValue={method.name} />
                <select name="type" defaultValue={method.type}>{Object.values(PaymentMethodType).map((type) => <option key={type} value={type}>{type}</option>)}</select>
                <label><input name="requiresReference" type="checkbox" defaultChecked={method.requiresReference} /> Ref.</label>
                <label><input name="active" type="checkbox" defaultChecked={method.active} /> Activo</label>
                <Badge>{method.active ? "Activo" : "Inactivo"}</Badge>
                <button className="ui-button ui-button-secondary ui-button-sm" type="submit">Guardar</button>
                <button className="ui-button ui-button-ghost ui-button-sm" formAction={deactivatePaymentMethodAction.bind(null, method.id)} type="submit">Desactivar</button>
              </form>
            ))}
          </div>
        </Card>
      </section>
    </div>
  );
}
