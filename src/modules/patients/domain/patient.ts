import { z } from "zod";

export const patientStatusValues = ["ACTIVE", "INACTIVE"] as const;

export const patientInputSchema = z.object({
  firstName: z.string().trim().min(2, "El nombre debe tener al menos 2 caracteres"),
  lastName: z.string().trim().min(2, "El apellido debe tener al menos 2 caracteres"),
  documentType: z.string().trim().min(2).max(20).default("DNI"),
  documentNumber: z.string().trim().min(4, "El documento debe tener al menos 4 caracteres").max(40),
  phone: z.string().trim().min(6, "El telefono debe tener al menos 6 caracteres").max(40),
  email: z.string().trim().email("Email invalido").optional().or(z.literal("")),
  status: z.enum(patientStatusValues).default("ACTIVE")
});

export type PatientInput = z.infer<typeof patientInputSchema>;

export function normalizePatientInput(input: PatientInput) {
  const parsed = patientInputSchema.parse(input);
  return {
    ...parsed,
    firstName: parsed.firstName.trim(),
    lastName: parsed.lastName.trim(),
    documentType: parsed.documentType.trim().toUpperCase(),
    documentNumber: parsed.documentNumber.trim(),
    phone: parsed.phone.trim(),
    email: parsed.email ? parsed.email.trim().toLowerCase() : null
  };
}
