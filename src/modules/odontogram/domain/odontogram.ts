import { DentalFindingCategory, DentalFindingStatus, DentalSurface } from "@prisma/client";
import { z } from "zod";
import { AccessDeniedError } from "@/shared/errors/app-error";

export const adultToothNumbers = [
  18, 17, 16, 15, 14, 13, 12, 11,
  21, 22, 23, 24, 25, 26, 27, 28,
  48, 47, 46, 45, 44, 43, 42, 41,
  31, 32, 33, 34, 35, 36, 37, 38
] as const;

export const dentalSurfaceLabels: Record<DentalSurface, string> = {
  VESTIBULAR: "Vestibular",
  LINGUAL_PALATAL: "Lingual/Palatina",
  MESIAL: "Mesial",
  DISTAL: "Distal",
  OCCLUSAL_INCISAL: "Oclusal/Incisal"
};

export const dentalStatusLabels: Record<DentalFindingStatus, string> = {
  HEALTHY: "Sano",
  CARIES: "Caries",
  FILLING: "Obturacion",
  CROWN: "Corona",
  IMPLANT: "Implante",
  MISSING: "Ausente",
  EXTRACTION_INDICATED: "Extraccion indicada",
  ROOT_CANAL: "Tratamiento de conducto",
  FRACTURE: "Fractura",
  OBSERVATION: "Observacion"
};

export const dentalCategoryLabels: Record<DentalFindingCategory, string> = {
  EXISTING: "Hallazgo existente",
  COMPLETED_TREATMENT: "Tratamiento realizado"
};

export const dentalStatusStyles: Record<DentalFindingStatus, { color: string; symbol: string }> = {
  HEALTHY: { color: "#16a34a", symbol: "S" },
  CARIES: { color: "#dc2626", symbol: "C" },
  FILLING: { color: "#2563eb", symbol: "O" },
  CROWN: { color: "#ca8a04", symbol: "Cr" },
  IMPLANT: { color: "#7c3aed", symbol: "I" },
  MISSING: { color: "#6b7280", symbol: "X" },
  EXTRACTION_INDICATED: { color: "#ea580c", symbol: "E" },
  ROOT_CANAL: { color: "#0891b2", symbol: "TC" },
  FRACTURE: { color: "#be123c", symbol: "F" },
  OBSERVATION: { color: "#475569", symbol: "?" }
};

export const odontogramEntryInputSchema = z.object({
  toothNumber: z.coerce.number().int().refine((value) => adultToothNumbers.includes(value as (typeof adultToothNumbers)[number]), {
    message: "La pieza debe pertenecer al odontograma permanente adulto"
  }),
  surface: z.enum(DentalSurface),
  status: z.enum(DentalFindingStatus),
  category: z.enum(DentalFindingCategory),
  note: z.string().trim().max(1000).optional(),
  professionalId: z.string().trim().min(1)
});

export type OdontogramEntryInput = z.infer<typeof odontogramEntryInputSchema>;

export function assertPatientTenant(resource: { organizationId: string; clinicId: string }, tenant: { organizationId: string; clinicId: string }) {
  if (resource.organizationId !== tenant.organizationId || resource.clinicId !== tenant.clinicId) {
    throw new AccessDeniedError("El odontograma pertenece a otro tenant");
  }
}
