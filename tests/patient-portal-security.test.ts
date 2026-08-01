import { describe, expect, it } from "vitest";
import { AccessDeniedError } from "@/shared/errors/app-error";
import { assertPortalOwnsPatient, patientPortalLoginSchema } from "@/modules/patients/domain/patient-portal";

describe("patient portal security", () => {
  it("rejects access to another patient profile", () => {
    expect(() => assertPortalOwnsPatient("patient_1", "patient_2")).toThrow(AccessDeniedError);
  });

  it("allows access to the linked patient profile", () => {
    expect(() => assertPortalOwnsPatient("patient_1", "patient_1")).not.toThrow();
  });

  it("validates patient portal credentials shape", () => {
    expect(patientPortalLoginSchema.safeParse({ email: "bad", password: "short" }).success).toBe(false);
    expect(patientPortalLoginSchema.safeParse({ email: "patient@example.test", password: "Paciente12345!" }).success).toBe(true);
  });
});
