import { notFound, redirect } from "next/navigation";
import { getPatientWorkspaceData } from "@/modules/patients/application/patient-workspace-service";
import type { PatientWorkspaceTab } from "@/modules/patients/domain/patient-workspace";
import { WorkspaceEmptyTab, WorkspaceLayout } from "@/modules/patients/presentation/workspace";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { AccessDeniedError, NotFoundError } from "@/shared/errors/app-error";
import { auditAccessDenied } from "@/shared/rbac/audit-denial";

export async function WorkspaceEmptyTabPage({
  patientId,
  activeTab,
  title,
  description,
  actionLabel
}: {
  patientId: string;
  activeTab: PatientWorkspaceTab;
  title: string;
  description: string;
  actionLabel: string;
}) {
  const { session, tenant } = await requireAuthenticatedContext();
  let data;
  try {
    data = await getPatientWorkspaceData(tenant, session, patientId);
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      await auditAccessDenied(session, tenant, "patients", error.message);
      redirect("/access-denied");
    }
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  return (
    <WorkspaceLayout activeTab={activeTab} data={data}>
      <WorkspaceEmptyTab title={title} description={description} actionLabel={actionLabel} />
    </WorkspaceLayout>
  );
}
