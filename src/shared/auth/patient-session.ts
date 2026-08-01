import { createHash, randomBytes } from "crypto";
import { cookies } from "next/headers";
import { prisma } from "@/shared/db/prisma";
import { AuthenticationError } from "@/shared/errors/app-error";

export const patientSessionCookieName = "gcos_patient_session";

export type PatientPortalSession = {
  sessionId: string;
  accountId: string;
  patientId: string;
  organizationId: string;
  clinicId: string;
  email: string;
  patientName: string;
};

export function hashPatientPortalToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createPatientPortalSession(accountId: string, organizationId: string, clinicId: string, patientId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 8);

  await prisma.patientPortalSession.create({
    data: {
      tokenHash: hashPatientPortalToken(token),
      accountId,
      organizationId,
      clinicId,
      patientId,
      expiresAt
    }
  });

  (await cookies()).set(patientSessionCookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    expires: expiresAt,
    path: "/portal"
  });
}

export async function getCurrentPatientPortalSession(): Promise<PatientPortalSession | null> {
  const token = (await cookies()).get(patientSessionCookieName)?.value;
  if (!token) return null;

  const session = await prisma.patientPortalSession.findFirst({
    where: {
      tokenHash: hashPatientPortalToken(token),
      revokedAt: null,
      expiresAt: { gt: new Date() }
    },
    include: {
      account: {
        include: { patient: true }
      }
    }
  });

  if (!session || session.account.status !== "ACTIVE" || session.account.patient.status !== "ACTIVE") return null;

  return {
    sessionId: session.id,
    accountId: session.accountId,
    patientId: session.patientId,
    organizationId: session.organizationId,
    clinicId: session.clinicId,
    email: session.account.email,
    patientName: `${session.account.patient.firstName} ${session.account.patient.lastName}`
  };
}

export async function requirePatientPortalSession() {
  const session = await getCurrentPatientPortalSession();
  if (!session) throw new AuthenticationError("Acceso de paciente requerido");
  return session;
}

export async function destroyCurrentPatientPortalSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(patientSessionCookieName)?.value;
  if (token) {
    await prisma.patientPortalSession.updateMany({
      where: { tokenHash: hashPatientPortalToken(token), revokedAt: null },
      data: { revokedAt: new Date() }
    });
  }
  cookieStore.delete(patientSessionCookieName);
}
