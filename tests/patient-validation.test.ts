import { describe, expect, it } from "vitest";
import { normalizePatientInput, patientInputSchema } from "@/modules/patients/domain/patient";

describe("patient validation", () => {
  it("normalizes administrative patient data", () => {
    const patient = normalizePatientInput({
      firstName: " Ana ",
      lastName: " Perez ",
      documentType: "dni",
      documentNumber: " 12345678 ",
      phone: " +5491112345678 ",
      email: " ANA@example.TEST ",
      status: "ACTIVE"
    });

    expect(patient).toMatchObject({
      firstName: "Ana",
      lastName: "Perez",
      documentType: "DNI",
      documentNumber: "12345678",
      phone: "+5491112345678",
      email: "ana@example.test",
      status: "ACTIVE"
    });
  });

  it("rejects incomplete patient data", () => {
    const result = patientInputSchema.safeParse({
      firstName: "A",
      lastName: "",
      documentType: "DNI",
      documentNumber: "1",
      phone: "123",
      status: "ACTIVE"
    });

    expect(result.success).toBe(false);
  });
});
