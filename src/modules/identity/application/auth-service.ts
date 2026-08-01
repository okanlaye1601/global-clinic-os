import { prisma } from "@/shared/db/prisma";
import { createSession, destroyCurrentSession, requireSession } from "@/shared/auth/session";
import { appendAuditEvent } from "@/modules/audit/application/audit-service";
import { verifyPassword } from "@/modules/identity/domain/password";
import { AuthenticationError, AccessDeniedError } from "@/shared/errors/app-error";
import { writeTechnicalLog } from "@/shared/logging/logger";

export async function loginWithPassword(email: string, password: string, requestId: string) {
  const startedAt = Date.now();
  const user = await prisma.user.findUnique({
    where: { email: email.toLowerCase() },
    include: {
      memberships: {
        where: { status: "ACTIVE" },
        include: { clinic: true, organization: true, role: true }
      }
    }
  });

  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    await appendAuditEvent({
      action: "LOGIN_FAILED",
      requestId,
      module: "identity",
      metadata: { email: email.toLowerCase() }
    });
    await writeTechnicalLog({
      level: "WARN",
      requestId,
      module: "identity",
      message: "Intento de login fallido",
      durationMs: Date.now() - startedAt,
      result: "denied",
      metadata: { email: email.toLowerCase() }
    });
    throw new AuthenticationError("Credenciales invalidas");
  }

  if (user.status !== "ACTIVE" || user.memberships.length === 0) {
    throw new AccessDeniedError("Usuario sin membresia activa");
  }

  const membership = user.memberships[0];
  await createSession(user.id, membership.organizationId, membership.clinicId);

  await appendAuditEvent({
    action: "LOGIN",
    actorUserId: user.id,
    organizationId: membership.organizationId,
    clinicId: membership.clinicId,
    requestId,
    module: "identity"
  });

  await writeTechnicalLog({
    level: "INFO",
    requestId,
    userId: user.id,
    organizationId: membership.organizationId,
    clinicId: membership.clinicId,
    module: "identity",
    message: "Login exitoso",
    durationMs: Date.now() - startedAt,
    result: "ok"
  });
}

export async function logout(requestId: string) {
  const startedAt = Date.now();
  const session = await requireSession();
  await destroyCurrentSession();
  await appendAuditEvent({
    action: "LOGOUT",
    actorUserId: session.userId,
    organizationId: session.organizationId,
    clinicId: session.clinicId,
    requestId,
    module: "identity"
  });
  await writeTechnicalLog({
    level: "INFO",
    requestId,
    userId: session.userId,
    organizationId: session.organizationId,
    clinicId: session.clinicId,
    module: "identity",
    message: "Logout exitoso",
    durationMs: Date.now() - startedAt,
    result: "ok"
  });
}
