import { ClinicalDocumentCategory, ClinicalDocumentSourceType, ClinicalDocumentStatus, ClinicalDocumentVisibility, InformedConsentStatus } from "@prisma/client";
import { z } from "zod";

export const maxDocumentSizeBytes = 10 * 1024 * 1024;

export const allowedDocumentMimeTypes = {
  "application/pdf": [".pdf"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"]
} as const;

export const documentMetaSchema = z.object({
  patientId: z.string().trim().min(1),
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(1000).optional().or(z.literal("")),
  category: z.nativeEnum(ClinicalDocumentCategory),
  visibility: z.nativeEnum(ClinicalDocumentVisibility).default("INTERNAL"),
  relatedTreatmentPlanId: z.string().trim().optional().or(z.literal("")),
  relatedBudgetId: z.string().trim().optional().or(z.literal("")),
  relatedPaymentId: z.string().trim().optional().or(z.literal(""))
});

export const generatedDocumentSchema = documentMetaSchema.extend({
  templateId: z.string().trim().min(1),
  content: z.string().trim().min(1)
});

export const documentVersionSchema = z.object({
  title: z.string().trim().min(3).max(160).optional(),
  content: z.string().trim().optional(),
  visibility: z.nativeEnum(ClinicalDocumentVisibility).optional()
});

export const templateSchema = z.object({
  name: z.string().trim().min(3).max(160),
  category: z.nativeEnum(ClinicalDocumentCategory),
  description: z.string().trim().max(1000).optional().or(z.literal("")),
  content: z.string().trim().min(10).max(12000),
  active: z.coerce.boolean().default(true)
});

export const consentSchema = z.object({
  patientId: z.string().trim().min(1),
  templateId: z.string().trim().min(1),
  treatmentPlanId: z.string().trim().optional().or(z.literal("")),
  treatmentProcedureId: z.string().trim().optional().or(z.literal("")),
  professionalId: z.string().trim().optional().or(z.literal("")),
  witnessName: z.string().trim().max(160).optional().or(z.literal("")),
  notes: z.string().trim().max(1000).optional().or(z.literal(""))
});

export const consentDecisionSchema = z.object({
  acceptedByPatientName: z.string().trim().min(3).max(160).optional().or(z.literal("")),
  patientDocumentNumber: z.string().trim().min(3).max(60).optional().or(z.literal("")),
  witnessName: z.string().trim().max(160).optional().or(z.literal("")),
  notes: z.string().trim().max(1000).optional().or(z.literal(""))
});

export type DocumentMetaInput = z.infer<typeof documentMetaSchema>;
export type GeneratedDocumentInput = z.infer<typeof generatedDocumentSchema>;
export type DocumentVersionInput = z.infer<typeof documentVersionSchema>;
export type TemplateInput = z.infer<typeof templateSchema>;
export type ConsentInput = z.infer<typeof consentSchema>;
export type ConsentDecisionInput = z.infer<typeof consentDecisionSchema>;

export function assertDocumentEditable(status: ClinicalDocumentStatus) {
  if (["ARCHIVED", "VOIDED"].includes(status)) throw new Error("El documento archivado o invalidado no permite edicion directa");
}

export function assertConsentCanChange(status: InformedConsentStatus) {
  if (["ACCEPTED", "DECLINED", "REVOKED"].includes(status)) throw new Error("Este consentimiento ya tiene una decision registrada");
}

export function sanitizeFileName(fileName: string) {
  return fileName.replace(/[/\\?%*:|"<>]/g, "-").replace(/\s+/g, " ").trim().slice(0, 140) || "documento";
}

export function validateStoredFile(file: { name: string; type: string; size: number }) {
  if (file.size > maxDocumentSizeBytes) throw new Error("El archivo supera el tamano maximo");
  const allowedExtensions = allowedDocumentMimeTypes[file.type as keyof typeof allowedDocumentMimeTypes];
  if (!allowedExtensions) throw new Error("Este tipo de archivo no esta permitido");
  const lower = file.name.toLowerCase();
  if (!allowedExtensions.some((extension) => lower.endsWith(extension))) throw new Error("La extension del archivo no coincide con el tipo permitido");
}

export function renderTemplate(content: string, variables: Record<string, string | undefined>) {
  return content.replace(/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g, (_match, key: string) => variables[key] ?? "");
}

export function extractTemplateVariables(content: string) {
  return Array.from(new Set(Array.from(content.matchAll(/\{\{\s*([a-zA-Z0-9_.]+)\s*\}\}/g)).map((match) => match[1])));
}

export function missingCriticalVariables(content: string, variables: Record<string, string | undefined>) {
  return extractTemplateVariables(content).filter((key) => !variables[key]);
}

export function sourceTypeLabel(sourceType: ClinicalDocumentSourceType) {
  return sourceType === "UPLOADED" ? "Cargado" : sourceType === "GENERATED" ? "Generado" : "Sistema";
}
