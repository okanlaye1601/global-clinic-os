import { createHash, randomBytes } from "crypto";
import { cookies } from "next/headers";
import { prisma } from "@/shared/db/prisma";
import { AuthenticationError } from "@/shared/errors/app-error";

export const sessionCookieName = "gcos_session";

export type AuthenticatedSession = {
  sessionId: string;
  userId: string;
  email: string;
  name: string;
  organizationId: string;
  clinicId: string;
  roleCode: string;
};

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: string, organizationId: string, clinicId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 8);

  await prisma.session.create({
    data: {
      userId,
      organizationId,
      clinicId,
      tokenHash: hashToken(token),
      expiresAt
    }
  });

  (await cookies()).set(sessionCookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    expires: expiresAt,
    path: "/"
  });

  return token;
}

export async function destroyCurrentSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(sessionCookieName)?.value;
  if (token) {
    await prisma.session.updateMany({
      where: { tokenHash: hashToken(token), revokedAt: null },
      data: { revokedAt: new Date() }
    });
  }
  cookieStore.delete(sessionCookieName);
}

export async function getCurrentSession(): Promise<AuthenticatedSession | null> {
  const token = (await cookies()).get(sessionCookieName)?.value;
  if (!token) return null;

  const session = await prisma.session.findFirst({
    where: {
      tokenHash: hashToken(token),
      revokedAt: null,
      expiresAt: { gt: new Date() }
    },
    include: {
      user: {
        include: {
          memberships: {
            include: { role: true },
            where: { status: "ACTIVE" }
          }
        }
      }
    }
  });

  if (!session || session.user.status !== "ACTIVE") return null;

  const membership = session.user.memberships.find(
    (item) => item.organizationId === session.organizationId && item.clinicId === session.clinicId
  );

  if (!membership) return null;

  return {
    sessionId: session.id,
    userId: session.userId,
    email: session.user.email,
    name: session.user.name,
    organizationId: session.organizationId,
    clinicId: session.clinicId,
    roleCode: membership.role.code
  };
}

export async function requireSession() {
  const session = await getCurrentSession();
  if (!session) throw new AuthenticationError();
  return session;
}
