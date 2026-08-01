import { z } from "zod";
import { AccessDeniedError } from "@/shared/errors/app-error";

export const patientPortalLoginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8)
});

export function assertPortalOwnsPatient(sessionPatientId: string, requestedPatientId: string) {
  if (sessionPatientId !== requestedPatientId) {
    throw new AccessDeniedError("El paciente solo puede acceder a su propia informacion");
  }
}
