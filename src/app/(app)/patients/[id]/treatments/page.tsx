import { notFound, redirect } from "next/navigation";
import { getPatientWorkspaceData } from "@/modules/patients/application/patient-workspace-service";
import { InfoCard, WorkspaceLayout } from "@/modules/patients/presentation/workspace";
import { listPatientTreatmentPlans } from "@/modules/treatments/application/treatment-service";
import { NewTreatmentPlanForm, TreatmentPlanCard } from "@/modules/treatments/presentation/treatment-workspace";
import { getSchedulingOptions } from "@/modules/scheduling/application/scheduling-options-service";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { AccessDeniedError, NotFoundError } from "@/shared/errors/app-error";
import { auditAccessDenied } from "@/shared/rbac/audit-denial";
import { EmptyState } from "@/shared/ui/components";

export default async function PatientTreatmentsPage({ params }: { params: Promise<{ id: string }> }) {
  const { session, tenant } = await requireAuthenticatedContext();
  const { id } = await params;
  let data;
  let plans;
  try {
    [data, plans] = await Promise.all([
      getPatientWorkspaceData(tenant, session, id),
      listPatientTreatmentPlans(tenant, id)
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
  return (
    <WorkspaceLayout activeTab="treatments" data={data}>
      <section className="dashboard-grid">
        <InfoCard title="Planes de tratamiento">
          {plans.length ? <div className="grid">{plans.map((plan) => <TreatmentPlanCard key={plan.id} patientId={id} plan={plan} />)}</div> : (
            <EmptyState title="Todavia no hay planes de tratamiento" description="Crea el primero para organizar los procedimientos clinicos del paciente." />
          )}
        </InfoCard>
        <NewTreatmentPlanForm patientId={id} professionals={professionals} />
      </section>
    </WorkspaceLayout>
  );
}
