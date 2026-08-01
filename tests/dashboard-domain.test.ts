import { describe, expect, it } from "vitest";
import { AuditAction } from "@prisma/client";
import { auditActionHuman, dayRange, minutesWaiting } from "@/modules/dashboard/domain/dashboard";

describe("dashboard domain", () => {
  it("calculates day boundaries", () => {
    const range = dayRange(new Date("2030-03-10T15:20:00.000Z"));
    expect(range.start.getHours()).toBe(0);
    expect(range.start.getMinutes()).toBe(0);
    expect(range.end.getTime() - range.start.getTime()).toBe(24 * 60 * 60 * 1000);
  });

  it("calculates non-negative waiting minutes", () => {
    expect(minutesWaiting(new Date("2030-01-01T10:00:00.000Z"), new Date("2030-01-01T10:45:00.000Z"))).toBe(45);
    expect(minutesWaiting(new Date("2030-01-01T11:00:00.000Z"), new Date("2030-01-01T10:45:00.000Z"))).toBe(0);
  });

  it("has a human label for every audit action", () => {
    for (const action of Object.values(AuditAction)) {
      expect(auditActionHuman[action].length).toBeGreaterThan(0);
    }
  });
});
