import { CashMovementType, PaymentMethodType } from "@prisma/client";
import { z } from "zod";

export const paymentInputSchema = z.object({
  patientId: z.string().trim().min(1),
  budgetId: z.string().trim().optional().or(z.literal("")),
  treatmentPlanId: z.string().trim().optional().or(z.literal("")),
  amount: z.coerce.number().positive(),
  currency: z.string().trim().min(3).max(3).default("ARS"),
  paymentMethodId: z.string().trim().min(1),
  reference: z.string().trim().max(160).optional().or(z.literal("")),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
  paidAt: z.string().trim().optional().or(z.literal(""))
});

export const cancelPaymentInputSchema = z.object({
  reason: z.string().trim().min(5).max(500)
});

export const paymentMethodInputSchema = z.object({
  name: z.string().trim().min(2).max(80),
  type: z.nativeEnum(PaymentMethodType),
  requiresReference: z.coerce.boolean().default(false),
  active: z.coerce.boolean().default(true)
});

export const cashSessionOpenSchema = z.object({
  openingAmount: z.coerce.number().min(0),
  notes: z.string().trim().max(500).optional().or(z.literal(""))
});

export const cashSessionCloseSchema = z.object({
  closingAmount: z.coerce.number().min(0),
  notes: z.string().trim().max(500).optional().or(z.literal(""))
});

export const cashMovementInputSchema = z.object({
  type: z.nativeEnum(CashMovementType),
  amount: z.coerce.number().positive(),
  description: z.string().trim().min(3).max(500)
});

export type PaymentInput = z.infer<typeof paymentInputSchema>;
export type CancelPaymentInput = z.infer<typeof cancelPaymentInputSchema>;
export type PaymentMethodInput = z.infer<typeof paymentMethodInputSchema>;
export type CashSessionOpenInput = z.infer<typeof cashSessionOpenSchema>;
export type CashSessionCloseInput = z.infer<typeof cashSessionCloseSchema>;
export type CashMovementInput = z.infer<typeof cashMovementInputSchema>;

export function assertAllocationWithinPayment(paymentAmount: number, allocations: Array<{ amount: number }>) {
  const allocated = allocations.reduce((sum, allocation) => sum + allocation.amount, 0);
  if (allocated > paymentAmount) throw new Error("La suma de asignaciones supera el monto del pago");
}

export function assertPaymentWithinBalance(amount: number, balance: number) {
  if (amount > balance) throw new Error("El monto supera el saldo disponible");
}

export function calculateBalance(total: number, paid: number) {
  return Number(Math.max(0, total - paid).toFixed(2));
}

export function financialStatus(total: number, paid: number) {
  if (paid <= 0) return "PENDING";
  return paid >= total ? "PAID" : "PARTIALLY_PAID";
}

export function calculateCashExpected(openingAmount: number, cashPayments: number, income: number, expense: number, adjustment: number) {
  return Number((openingAmount + cashPayments + income - expense + adjustment).toFixed(2));
}

export function calculateCashDifference(closingAmount: number, expectedAmount: number) {
  return Number((closingAmount - expectedAmount).toFixed(2));
}

export function receiptNumber(year: number, sequence: number) {
  return `REC-${year}-${String(sequence).padStart(6, "0")}`;
}
