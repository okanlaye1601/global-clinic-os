import { notFound, redirect } from "next/navigation";
import { getPatientWorkspaceData } from "@/modules/patients/application/patient-workspace-service";
import { WorkspaceLayout } from "@/modules/patients/presentation/workspace";
import { getCurrentCashSession } from "@/modules/payments/application/cash-service";
import { listPaymentMethods } from "@/modules/payments/application/payment-method-service";
import { getPatientAccountStatement } from "@/modules/payments/application/payment-service";
import { PaymentWorkspace } from "@/modules/payments/presentation/payment-workspace";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { AccessDeniedError, NotFoundError } from "@/shared/errors/app-error";
import { auditAccessDenied } from "@/shared/rbac/audit-denial";

export default async function PatientPaymentsPage({ params }: { params: Promise<{ id: string }> }) {
  const { session, tenant } = await requireAuthenticatedContext();
  const { id } = await params;
  let data;
  let statement;
  let methods;
  let currentCashSession;
  try {
    [data, statement, methods, currentCashSession] = await Promise.all([
      getPatientWorkspaceData(tenant, session, id),
      getPatientAccountStatement(tenant, id),
      listPaymentMethods(tenant),
      getCurrentCashSession(tenant).catch(() => null)
    ]);
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      await auditAccessDenied(session, tenant, "payments", error.message);
      redirect("/access-denied");
    }
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  return (
    <WorkspaceLayout activeTab="payments" data={data}>
      <PaymentWorkspace currentCashSession={currentCashSession} methods={methods} patientId={id} statement={statement} />
    </WorkspaceLayout>
  );
}
