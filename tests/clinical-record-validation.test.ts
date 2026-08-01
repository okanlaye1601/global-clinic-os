import { describe, expect, it } from "vitest";
import { AccessDeniedError } from "@/shared/errors/app-error";
import {
  assertPatientScope,
  clinicalAttachmentInputSchema,
  clinicalEvolutionNoteInputSchema,
  clinicalRecordInputSchema,
  clinicalRecordSnapshot
} from "@/modules/clinical/domain/clinical-record";

describe("clinical record validation", () => {
  it("validates the clinical summary fields without requiring real clinical data", () => {
    const result = clinicalRecordInputSchema.safeParse({
      summary: "Ficha demo",
      consultationReason: "Control",
      medicalHistory: "",
      allergies: "Sin alergias registradas",
      currentMedication: "",
      systemicDiseases: "",
      relevantHabits: "",
      generalObservations: "",
      changeReason: "Carga inicial"
    });

    expect(result.success).toBe(true);
  });

  it("rejects oversized clinical notes and invalid attachments", () => {
    expect(clinicalEvolutionNoteInputSchema.safeParse({ note: "ok" }).success).toBe(false);
    expect(clinicalAttachmentInputSchema.safeParse({
      type: "IMAGE",
      fileName: "rx.png",
      storageKey: "clinical/rx.png",
      mimeType: "image/png",
      sizeBytes: 25_000_001
    }).success).toBe(false);
  });

  it("keeps version snapshots limited to clinical record fields", () => {
    const snapshot = clinicalRecordSnapshot({
      summary: "Resumen",
      consultationReason: "Motivo",
      medicalHistory: "Antecedentes",
      allergies: "Alergias",
      currentMedication: "Medicacion",
      systemicDiseases: "Sistemicas",
      relevantHabits: "Habitos",
      generalObservations: "Observaciones"
    });

    expect(snapshot).toEqual({
      summary: "Resumen",
      consultationReason: "Motivo",
      medicalHistory: "Antecedentes",
      allergies: "Alergias",
      currentMedication: "Medicacion",
      systemicDiseases: "Sistemicas",
      relevantHabits: "Habitos",
      generalObservations: "Observaciones"
    });
  });

  it("enforces patient portal isolation", () => {
    expect(() => assertPatientScope("patient_a", "patient_b")).toThrow(AccessDeniedError);
    expect(() => assertPatientScope("patient_a", "patient_a")).not.toThrow();
  });
});
