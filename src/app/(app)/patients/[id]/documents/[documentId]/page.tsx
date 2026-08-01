import { notFound, redirect } from "next/navigation";
import { getDocument } from "@/modules/documents/application/document-service";
import { DocumentDetail } from "@/modules/documents/presentation/document-workspace";
import { getPatientWorkspaceData } from "@/modules/patients/application/patient-workspace-service";
import { WorkspaceLayout, Timeline } from "@/modules/patients/presentation/workspace";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { AccessDeniedError, NotFoundError } from "@/shared/errors/app-error";
import { auditAccessDenied } from "@/shared/rbac/audit-denial";

export default async function DocumentDetailPage({ params }: { params: Promise<{ id: string; documentId: string }> }) {
  const { session, tenant } = await requireAuthenticatedContext();
  const { id, documentId } = await params;
  let data;
  let document;
  try {
    [data, document] = await Promise.all([
      getPatientWorkspaceData(tenant, session, id),
      getDocument(tenant, documentId)
    ]);
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      await auditAccessDenied(session, tenant, "documents", error.message);
      redirect("/access-denied");
    }
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  return (
    <WorkspaceLayout activeTab="documents" data={data} inspector={<Timeline items={data.activity.filter((item) => item.description.toLowerCase().includes("documento") || item.description.toLowerCase().includes("consentimiento"))} emptyTitle="Sin eventos documentales" />}>
      <DocumentDetail document={document} patientId={id} />
    </WorkspaceLayout>
  );
}
