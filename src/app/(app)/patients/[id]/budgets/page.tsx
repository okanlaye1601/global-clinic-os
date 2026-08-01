import { notFound, redirect } from "next/navigation";
import { getPatientWorkspaceData } from "@/modules/patients/application/patient-workspace-service";
import { WorkspaceLayout } from "@/modules/patients/presentation/workspace";
import { listPatientBudgets } from "@/modules/budgets/application/budget-service";
import { BudgetWorkspace } from "@/modules/budgets/presentation/budget-workspace";
import { listPatientTreatmentPlans } from "@/modules/treatments/application/treatment-service";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { AccessDeniedError, NotFoundError } from "@/shared/errors/app-error";
import { auditAccessDenied } from "@/shared/rbac/audit-denial";

export default async function PatientBudgetsPage({ params }: { params: Promise<{ id: string }> }) {
  const { session, tenant } = await requireAuthenticatedContext();
  const { id } = await params;
  let data;
  let budgets;
  let treatmentPlans;
  try {
    [data, budgets, treatmentPlans] = await Promise.all([
      getPatientWorkspaceData(tenant, session, id),
      listPatientBudgets(tenant, id),
      listPatientTreatmentPlans(tenant, id)
    ]);
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      await auditAccessDenied(session, tenant, "budgets", error.message);
      redirect("/access-denied");
    }
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  return (
    <WorkspaceLayout activeTab="budgets" data={data}>
      <BudgetWorkspace patientId={id} budgets={budgets} treatmentPlans={treatmentPlans} />
    </WorkspaceLayout>
  );
}
