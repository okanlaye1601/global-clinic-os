import { DentalFindingCategory, DentalFindingStatus, DentalSurface } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { AccessDeniedError } from "@/shared/errors/app-error";
import {
  adultToothNumbers,
  assertPatientTenant,
  dentalStatusStyles,
  odontogramEntryInputSchema
} from "@/modules/odontogram/domain/odontogram";

describe("odontogram validation", () => {
  it("contains the permanent adult odontogram pieces", () => {
    expect(adultToothNumbers).toHaveLength(32);
    expect(adultToothNumbers).toContain(18);
    expect(adultToothNumbers).toContain(38);
    expect(adultToothNumbers).not.toContain(55);
  });

  it("validates dental surfaces, statuses and categories", () => {
    const result = odontogramEntryInputSchema.safeParse({
      toothNumber: 16,
      surface: DentalSurface.OCCLUSAL_INCISAL,
      status: DentalFindingStatus.CARIES,
      category: DentalFindingCategory.EXISTING,
      note: "Hallazgo demo",
      professionalId: "user_1"
    });

    expect(result.success).toBe(true);
  });

  it("rejects non-adult teeth and oversized notes", () => {
    expect(odontogramEntryInputSchema.safeParse({
      toothNumber: 55,
      surface: DentalSurface.MESIAL,
      status: DentalFindingStatus.HEALTHY,
      category: DentalFindingCategory.COMPLETED_TREATMENT,
      note: "x",
      professionalId: "user_1"
    }).success).toBe(false);

    expect(odontogramEntryInputSchema.safeParse({
      toothNumber: 11,
      surface: DentalSurface.MESIAL,
      status: DentalFindingStatus.OBSERVATION,
      category: DentalFindingCategory.EXISTING,
      note: "x".repeat(1001),
      professionalId: "user_1"
    }).success).toBe(false);
  });

  it("has visual styles for every allowed status", () => {
    for (const status of Object.values(DentalFindingStatus)) {
      expect(dentalStatusStyles[status].color).toMatch(/^#/);
      expect(dentalStatusStyles[status].symbol.length).toBeGreaterThan(0);
    }
  });

  it("enforces tenant isolation", () => {
    expect(() => assertPatientTenant(
      { organizationId: "org_a", clinicId: "clinic_a" },
      { organizationId: "org_a", clinicId: "clinic_b" }
    )).toThrow(AccessDeniedError);
  });
});
