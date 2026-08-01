import { NextResponse } from "next/server";
import { downloadDocument } from "@/modules/documents/application/document-service";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { resolveRequestId } from "@/shared/logging/request-id";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string; documentId: string }> }) {
  const { session, tenant } = await requireAuthenticatedContext();
  const { documentId } = await params;
  const payload = await downloadDocument(tenant, session.userId, await resolveRequestId(), documentId);
  return new NextResponse(payload.bytes, {
    headers: {
      "Content-Type": payload.mimeType,
      "Content-Disposition": `inline; filename="${encodeURIComponent(payload.fileName)}"`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store"
    }
  });
}
