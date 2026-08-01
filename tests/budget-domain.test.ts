import { DiscountType } from "@prisma/client";
import { describe, expect, it } from "vitest";
import {
  assertBudgetAcceptable,
  assertBudgetEditable,
  calculateBudgetTotal,
  calculateProcedureBudgetItemTotal,
  formatBudgetVersionLabel,
  resolveBudgetStatusFromItems
} from "@/modules/budgets/domain/budget";

describe("budget domain", () => {
  it("calculates budget totals without floats leaking into results", () => {
    expect(calculateBudgetTotal(30000, 1000, 2100)).toBe(31100);
    expect(() => calculateBudgetTotal(1000, 1200, 0)).toThrow("descuento");
  });

  it("copies treatment procedure prices into budget item totals", () => {
    expect(calculateProcedureBudgetItemTotal(2, 1000, DiscountType.NONE, 0)).toEqual({ discount: 0, total: 2000 });
    expect(calculateProcedureBudgetItemTotal(2, 1000, DiscountType.PERCENTAGE, 10)).toEqual({ discount: 200, total: 1800 });
    expect(calculateProcedureBudgetItemTotal(2, 1000, DiscountType.FIXED, 500)).toEqual({ discount: 500, total: 1500 });
  });

  it("resolves accepted and partially accepted status from items", () => {
    expect(resolveBudgetStatusFromItems([{ status: "ACCEPTED" }, { status: "ACCEPTED" }])).toBe("ACCEPTED");
    expect(resolveBudgetStatusFromItems([{ status: "ACCEPTED" }, { status: "REJECTED" }])).toBe("PARTIALLY_ACCEPTED");
    expect(resolveBudgetStatusFromItems([{ status: "REJECTED" }])).toBe("REJECTED");
  });

  it("guards accepted and expired budgets", () => {
    expect(() => assertBudgetEditable("ACCEPTED")).toThrow("edicion");
    expect(() => assertBudgetAcceptable("SENT", new Date(Date.now() - 1000))).toThrow("expirado");
    expect(() => assertBudgetAcceptable("ACCEPTED", new Date(Date.now() + 100000))).toThrow("aceptado");
  });

  it("formats version labels", () => {
    expect(formatBudgetVersionLabel("PRES-0001", 2)).toBe("PRES-0001 V2");
  });
});
