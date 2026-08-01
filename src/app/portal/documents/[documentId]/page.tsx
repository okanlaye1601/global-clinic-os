import { redirect } from "next/navigation";
import { getPortalDocument } from "@/modules/documents/application/document-service";
import { DocumentPrint } from "@/modules/documents/presentation/document-workspace";
import { requirePatientPortalSession } from "@/shared/auth/patient-session";

export default async function PortalDocumentPage({ params }: { params: Promise<{ documentId: string }> }) {
  let session;
  try {
    session = await requirePatientPortalSession();
  } catch {
    redirect("/portal/login");
  }
  const { documentId } = await params;
  const document = await getPortalDocument(session, documentId);
  return (
    <main className="content">
      <section className="panel">
        <a className="muted" href="/portal">Volver al portal</a>
        <DocumentPrint document={document} />
        <p><a href={`/portal/documents/${document.id}/download`}>Descargar</a></p>
      </section>
    </main>
  );
}
