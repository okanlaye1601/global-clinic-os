import { NextResponse } from "next/server";
import { downloadPortalDocument } from "@/modules/documents/application/document-service";
import { requirePatientPortalSession } from "@/shared/auth/patient-session";

export async function GET(_request: Request, { params }: { params: Promise<{ documentId: string }> }) {
  const session = await requirePatientPortalSession();
  const { documentId } = await params;
  const payload = await downloadPortalDocument(session, documentId);
  return new NextResponse(payload.bytes, {
    headers: {
      "Content-Type": payload.mimeType,
      "Content-Disposition": `inline; filename="${encodeURIComponent(payload.fileName)}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store"
    }
  });
}
