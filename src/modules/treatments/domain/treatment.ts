import { DentalSurface, DiscountType, TreatmentPlanStatus, TreatmentProcedureStatus } from "@prisma/client";
import { z } from "zod";

export const treatmentPlanInputSchema = z.object({
  name: z.string().trim().min(3).max(160),
  description: z.string().trim().max(1000).optional().or(z.literal("")),
  diagnosis: z.string().trim().max(1000).optional().or(z.literal("")),
  professionalId: z.string().trim().optional().or(z.literal("")),
  notes: z.string().trim().max(1000).optional().or(z.literal(""))
});

export const treatmentProcedureInputSchema = z.object({
  name: z.string().trim().min(3).max(160),
  internalCode: z.string().trim().max(60).optional().or(z.literal("")),
  description: z.string().trim().max(1000).optional().or(z.literal("")),
  toothNumber: z.coerce.number().int().min(11).max(48).optional().or(z.literal("")),
  surface: z.nativeEnum(DentalSurface).optional().or(z.literal("")),
  quantity: z.coerce.number().positive().max(999),
  unitPrice: z.coerce.number().min(0).max(999999999),
  discountType: z.nativeEnum(DiscountType).default("NONE"),
  discountValue: z.coerce.number().min(0).max(999999999).optional(),
  professionalId: z.string().trim().optional().or(z.literal("")),
  estimatedDate: z.string().trim().optional().or(z.literal("")),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
  odontogramFindingId: z.string().trim().optional().or(z.literal(""))
});

export type TreatmentPlanInput = z.infer<typeof treatmentPlanInputSchema>;
export type TreatmentProcedureInput = z.infer<typeof treatmentProcedureInputSchema>;

export function calculateProcedureTotal(quantity: number, unitPrice: number, discountType: DiscountType, discountValue = 0) {
  const subtotal = quantity * unitPrice;
  const discount = discountType === "PERCENTAGE" ? subtotal * (discountValue / 100) : discountType === "FIXED" ? discountValue : 0;
  const total = Math.max(0, subtotal - discount);
  if (discount > subtotal) throw new Error("El descuento no puede superar el subtotal");
  return Number(total.toFixed(2));
}

const planTransitions: Record<TreatmentPlanStatus, TreatmentPlanStatus[]> = {
  DRAFT: ["PROPOSED", "ACCEPTED", "CANCELLED"],
  PROPOSED: ["ACCEPTED", "CANCELLED", "DRAFT"],
  ACCEPTED: ["IN_PROGRESS", "CANCELLED"],
  IN_PROGRESS: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: []
};

const procedureTransitions: Record<TreatmentProcedureStatus, TreatmentProcedureStatus[]> = {
  PENDING: ["SCHEDULED", "IN_PROGRESS", "CANCELLED"],
  SCHEDULED: ["IN_PROGRESS", "COMPLETED", "CANCELLED"],
  IN_PROGRESS: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: []
};

export function canTransitionTreatmentPlan(from: TreatmentPlanStatus, to: TreatmentPlanStatus) {
  return from === to || planTransitions[from].includes(to);
}

export function canTransitionTreatmentProcedure(from: TreatmentProcedureStatus, to: TreatmentProcedureStatus) {
  return from === to || procedureTransitions[from].includes(to);
}

export function assertTreatmentPlanTransition(from: TreatmentPlanStatus, to: TreatmentPlanStatus) {
  if (!canTransitionTreatmentPlan(from, to)) throw new Error(`Transicion de plan invalida: ${from} -> ${to}`);
}

export function assertTreatmentProcedureTransition(from: TreatmentProcedureStatus, to: TreatmentProcedureStatus) {
  if (!canTransitionTreatmentProcedure(from, to)) throw new Error(`Transicion de procedimiento invalida: ${from} -> ${to}`);
}
