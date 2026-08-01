import { notFound, redirect } from "next/navigation";
import { getPatientWorkspaceData } from "@/modules/patients/application/patient-workspace-service";
import { listPatientAISuggestions } from "@/modules/ai/application/copilot-service";
import { WorkspaceLayout } from "@/modules/patients/presentation/workspace";
import { getTreatmentPlan } from "@/modules/treatments/application/treatment-service";
import { TreatmentPlanDetail } from "@/modules/treatments/presentation/treatment-workspace";
import { getSchedulingOptions } from "@/modules/scheduling/application/scheduling-options-service";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { AccessDeniedError, NotFoundError } from "@/shared/errors/app-error";
import { auditAccessDenied } from "@/shared/rbac/audit-denial";

export default async function TreatmentPlanDetailPage({ params }: { params: Promise<{ id: string; planId: string }> }) {
  const { session, tenant } = await requireAuthenticatedContext();
  const { id, planId } = await params;
  let data;
  let plan;
  try {
    [data, plan] = await Promise.all([
      getPatientWorkspaceData(tenant, session, id),
      getTreatmentPlan(tenant, planId)
    ]);
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      await auditAccessDenied(session, tenant, "treatments", error.message);
      redirect("/access-denied");
    }
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
  const { professionals } = await getSchedulingOptions(tenant);
  const suggestions = await listPatientAISuggestions(tenant, id, ["TREATMENT_EXPLANATION"]);
  return (
    <WorkspaceLayout activeTab="treatments" data={data}>
      <TreatmentPlanDetail patientId={id} plan={plan} professionals={professionals} aiSuggestions={suggestions.filter((suggestion) => {
        const reference = suggestion.contextReference as { treatmentPlanId?: string };
        return reference.treatmentPlanId === plan.id;
      })} />
    </WorkspaceLayout>
  );
}
