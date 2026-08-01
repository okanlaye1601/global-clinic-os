import { notFound, redirect } from "next/navigation";
import { getDocument, printDocument } from "@/modules/documents/application/document-service";
import { DocumentPrint } from "@/modules/documents/presentation/document-workspace";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { resolveRequestId } from "@/shared/logging/request-id";
import { AccessDeniedError, NotFoundError } from "@/shared/errors/app-error";
import { auditAccessDenied } from "@/shared/rbac/audit-denial";

export default async function DocumentPrintPage({ params }: { params: Promise<{ id: string; documentId: string }> }) {
  const { session, tenant } = await requireAuthenticatedContext();
  const { documentId } = await params;
  let document;
  try {
    await printDocument(tenant, session.userId, await resolveRequestId(), documentId);
    document = await getDocument(tenant, documentId);
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      await auditAccessDenied(session, tenant, "documents", error.message);
      redirect("/access-denied");
    }
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
  return <DocumentPrint document={document} />;
}
