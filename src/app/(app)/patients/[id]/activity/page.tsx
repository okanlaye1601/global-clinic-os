import { notFound, redirect } from "next/navigation";
import { getPatientWorkspaceData } from "@/modules/patients/application/patient-workspace-service";
import { InfoCard, Timeline, WorkspaceLayout } from "@/modules/patients/presentation/workspace";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { AccessDeniedError, NotFoundError } from "@/shared/errors/app-error";
import { auditAccessDenied } from "@/shared/rbac/audit-denial";

export default async function PatientActivityPage({ params }: { params: Promise<{ id: string }> }) {
  const { session, tenant } = await requireAuthenticatedContext();
  const { id } = await params;
  let data;
  try {
    data = await getPatientWorkspaceData(tenant, session, id);
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      await auditAccessDenied(session, tenant, "patients", error.message);
      redirect("/access-denied");
    }
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  return (
    <WorkspaceLayout activeTab="activity" data={data}>
      <InfoCard title="Actividad del paciente">
        <Timeline items={data.activity} />
      </InfoCard>
    </WorkspaceLayout>
  );
}
