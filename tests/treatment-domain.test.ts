import { DiscountType } from "@prisma/client";
import { describe, expect, it } from "vitest";
import {
  assertTreatmentPlanTransition,
  calculateProcedureTotal,
  canTransitionTreatmentProcedure
} from "@/modules/treatments/domain/treatment";

describe("treatment domain", () => {
  it("calculates totals with fixed and percentage discounts", () => {
    expect(calculateProcedureTotal(2, 1000, DiscountType.NONE, 0)).toBe(2000);
    expect(calculateProcedureTotal(2, 1000, DiscountType.PERCENTAGE, 10)).toBe(1800);
    expect(calculateProcedureTotal(2, 1000, DiscountType.FIXED, 500)).toBe(1500);
  });

  it("rejects discounts above subtotal", () => {
    expect(() => calculateProcedureTotal(1, 1000, DiscountType.FIXED, 1200)).toThrow("descuento");
  });

  it("validates treatment plan transitions", () => {
    expect(() => assertTreatmentPlanTransition("DRAFT", "ACCEPTED")).not.toThrow();
    expect(() => assertTreatmentPlanTransition("COMPLETED", "IN_PROGRESS")).toThrow("Transicion");
  });

  it("validates procedure transitions", () => {
    expect(canTransitionTreatmentProcedure("PENDING", "IN_PROGRESS")).toBe(true);
    expect(canTransitionTreatmentProcedure("COMPLETED", "PENDING")).toBe(false);
  });
});
