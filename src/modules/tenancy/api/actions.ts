"use server";

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { hashToken, sessionCookieName } from "@/shared/auth/session";
import { prisma } from "@/shared/db/prisma";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { appendAuditEvent } from "@/modules/audit/application/audit-service";
import { resolveRequestId } from "@/shared/logging/request-id";

export async function switchTenantAction(formData: FormData) {
  const clinicId = String(formData.get("clinicId") ?? "");
  const { session } = await requireAuthenticatedContext();
  const membership = await prisma.membership.findFirstOrThrow({
    where: { userId: session.userId, clinicId, status: "ACTIVE" }
  });

  const token = (await cookies()).get(sessionCookieName)?.value;
  if (token) {
    await prisma.session.updateMany({
      where: { tokenHash: hashToken(token), revokedAt: null },
      data: { organizationId: membership.organizationId, clinicId: membership.clinicId }
    });
  }

  await appendAuditEvent({
    action: "TENANT_CHANGED",
    actorUserId: session.userId,
    organizationId: membership.organizationId,
    clinicId: membership.clinicId,
    requestId: await resolveRequestId(),
    module: "tenancy"
  });

  redirect("/dashboard");
}
