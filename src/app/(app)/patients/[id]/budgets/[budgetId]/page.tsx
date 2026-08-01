import { notFound, redirect } from "next/navigation";
import { getBudget } from "@/modules/budgets/application/budget-service";
import { BudgetDetail } from "@/modules/budgets/presentation/budget-workspace";
import { getPatientWorkspaceData } from "@/modules/patients/application/patient-workspace-service";
import { WorkspaceLayout, Timeline } from "@/modules/patients/presentation/workspace";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { AccessDeniedError, NotFoundError } from "@/shared/errors/app-error";
import { auditAccessDenied } from "@/shared/rbac/audit-denial";

export default async function BudgetDetailPage({ params }: { params: Promise<{ id: string; budgetId: string }> }) {
  const { session, tenant } = await requireAuthenticatedContext();
  const { id, budgetId } = await params;
  let data;
  let budget;
  try {
    [data, budget] = await Promise.all([
      getPatientWorkspaceData(tenant, session, id),
      getBudget(tenant, budgetId)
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
    <WorkspaceLayout activeTab="budgets" data={data} inspector={<Timeline items={data.activity.filter((item) => item.description.toLowerCase().includes("presupuesto"))} emptyTitle="Sin eventos de presupuesto" />}>
      <BudgetDetail patientId={id} budget={budget} />
    </WorkspaceLayout>
  );
}
