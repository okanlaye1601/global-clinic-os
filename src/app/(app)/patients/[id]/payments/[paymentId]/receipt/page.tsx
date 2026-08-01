import { notFound, redirect } from "next/navigation";
import { getPayment } from "@/modules/payments/application/payment-service";
import { ReceiptView } from "@/modules/payments/presentation/payment-workspace";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { AccessDeniedError, NotFoundError } from "@/shared/errors/app-error";
import { auditAccessDenied } from "@/shared/rbac/audit-denial";

export default async function PaymentReceiptPage({ params }: { params: Promise<{ id: string; paymentId: string }> }) {
  const { session, tenant } = await requireAuthenticatedContext();
  const { paymentId } = await params;
  let payment;
  try {
    payment = await getPayment(tenant, paymentId);
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      await auditAccessDenied(session, tenant, "payments", error.message);
      redirect("/access-denied");
    }
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
  return <ReceiptView payment={payment} />;
}
