import { describe, expect, it } from "vitest";
import {
  assertAllocationWithinPayment,
  assertPaymentWithinBalance,
  calculateBalance,
  calculateCashDifference,
  calculateCashExpected,
  financialStatus,
  receiptNumber
} from "@/modules/payments/domain/payment";

describe("payment domain", () => {
  it("calculates total and partial balances", () => {
    expect(calculateBalance(25000, 10000)).toBe(15000);
    expect(financialStatus(25000, 0)).toBe("PENDING");
    expect(financialStatus(25000, 10000)).toBe("PARTIALLY_PAID");
    expect(financialStatus(25000, 25000)).toBe("PAID");
  });

  it("rejects payments and allocations above available amounts", () => {
    expect(() => assertPaymentWithinBalance(30000, 25000)).toThrow("saldo");
    expect(() => assertAllocationWithinPayment(10000, [{ amount: 6000 }, { amount: 5000 }])).toThrow("asignaciones");
  });

  it("calculates cash expected amount and difference", () => {
    expect(calculateCashExpected(50000, 25000, 5000, 1000, -500)).toBe(78500);
    expect(calculateCashDifference(78000, 78500)).toBe(-500);
  });

  it("generates receipt numbers", () => {
    expect(receiptNumber(2026, 7)).toBe("REC-2026-000007");
  });
});
