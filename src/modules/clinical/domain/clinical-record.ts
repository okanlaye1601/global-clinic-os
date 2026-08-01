import { ClinicalAttachmentType } from "@prisma/client";
import { z } from "zod";
import { AccessDeniedError } from "@/shared/errors/app-error";

const clinicalText = z.string().trim().max(4000);

export const clinicalRecordInputSchema = z.object({
  summary: clinicalText,
  consultationReason: clinicalText,
  medicalHistory: clinicalText,
  allergies: clinicalText,
  currentMedication: clinicalText,
  systemicDiseases: clinicalText,
  relevantHabits: clinicalText,
  generalObservations: clinicalText,
  changeReason: z.string().trim().max(240).optional()
});

export const clinicalEvolutionNoteInputSchema = z.object({
  note: z.string().trim().min(3).max(4000)
});

export const clinicalAttachmentInputSchema = z.object({
  type: z.enum(ClinicalAttachmentType),
  fileName: z.string().trim().min(3).max(180),
  storageKey: z.string().trim().min(3).max(240),
  mimeType: z.string().trim().min(3).max(120),
  sizeBytes: z.coerce.number().int().positive().max(25_000_000).optional(),
  description: z.string().trim().max(500).optional()
});

export type ClinicalRecordInput = z.infer<typeof clinicalRecordInputSchema>;
export type ClinicalEvolutionNoteInput = z.infer<typeof clinicalEvolutionNoteInputSchema>;
export type ClinicalAttachmentInput = z.infer<typeof clinicalAttachmentInputSchema>;

export function clinicalRecordSnapshot(input: Omit<ClinicalRecordInput, "changeReason">) {
  return {
    summary: input.summary,
    consultationReason: input.consultationReason,
    medicalHistory: input.medicalHistory,
    allergies: input.allergies,
    currentMedication: input.currentMedication,
    systemicDiseases: input.systemicDiseases,
    relevantHabits: input.relevantHabits,
    generalObservations: input.generalObservations
  };
}

export function assertPatientScope(sessionPatientId: string, requestedPatientId: string) {
  if (sessionPatientId !== requestedPatientId) {
    throw new AccessDeniedError("El paciente solo puede acceder a su propia historia clinica");
  }
}
