import { BudgetItemStatus, BudgetStatus, DiscountType } from "@prisma/client";
import { z } from "zod";

export const budgetTermsSchema = z.object({
  notes: z.string().trim().max(1500).optional().or(z.literal("")),
  discount: z.coerce.number().min(0).max(999999999).default(0),
  tax: z.coerce.number().min(0).max(999999999).default(0),
  expiresAt: z.string().trim().min(10)
});

export const budgetAcceptanceSchema = z.object({
  acceptedItemIds: z.array(z.string().min(1)).min(1)
});

export type BudgetTermsInput = z.infer<typeof budgetTermsSchema>;
export type BudgetAcceptanceInput = z.infer<typeof budgetAcceptanceSchema>;

export function calculateBudgetTotal(subtotal: number, discount = 0, tax = 0) {
  if (discount > subtotal) throw new Error("El descuento no puede superar el subtotal");
  return Number((subtotal - discount + tax).toFixed(2));
}

export function calculateProcedureBudgetItemTotal(quantity: number, unitPrice: number, discountType: DiscountType, discountValue = 0) {
  const subtotal = quantity * unitPrice;
  const discount = discountType === "PERCENTAGE" ? subtotal * (discountValue / 100) : discountType === "FIXED" ? discountValue : 0;
  if (discount > subtotal) throw new Error("El descuento no puede superar el subtotal");
  return {
    discount: Number(discount.toFixed(2)),
    total: Number((subtotal - discount).toFixed(2))
  };
}

export function assertBudgetEditable(status: BudgetStatus) {
  if (["ACCEPTED", "PARTIALLY_ACCEPTED", "REJECTED", "EXPIRED"].includes(status)) {
    throw new Error("Este presupuesto ya no permite edicion");
  }
}

export function assertBudgetAcceptable(status: BudgetStatus, expiresAt: Date, now = new Date()) {
  if (expiresAt < now) throw new Error("No se puede aceptar un presupuesto expirado");
  if (["ACCEPTED", "PARTIALLY_ACCEPTED"].includes(status)) throw new Error("El presupuesto ya fue aceptado");
  if (["REJECTED", "EXPIRED"].includes(status)) throw new Error("El presupuesto ya no esta disponible");
}

export function resolveBudgetStatusFromItems(items: Array<{ status: BudgetItemStatus }>) {
  const accepted = items.filter((item) => item.status === "ACCEPTED").length;
  if (accepted === 0) return "REJECTED" as BudgetStatus;
  return accepted === items.length ? "ACCEPTED" as BudgetStatus : "PARTIALLY_ACCEPTED" as BudgetStatus;
}

export function formatBudgetVersionLabel(budgetNumber: string, version: number) {
  return `${budgetNumber} V${version}`;
}
