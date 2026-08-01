import { describe, expect, it } from "vitest";
import {
  assertConsentCanChange,
  assertDocumentEditable,
  extractTemplateVariables,
  missingCriticalVariables,
  renderTemplate,
  sanitizeFileName,
  validateStoredFile
} from "@/modules/documents/domain/document";

describe("document domain", () => {
  it("validates allowed file types and size", () => {
    expect(() => validateStoredFile({ name: "estudio.pdf", type: "application/pdf", size: 1024 })).not.toThrow();
    expect(() => validateStoredFile({ name: "estudio.exe", type: "application/x-msdownload", size: 1024 })).toThrow("tipo");
    expect(() => validateStoredFile({ name: "estudio.pdf", type: "application/pdf", size: 11 * 1024 * 1024 })).toThrow("tamano");
  });

  it("rejects mismatched extension and sanitizes dangerous names", () => {
    expect(() => validateStoredFile({ name: "imagen.txt", type: "image/png", size: 1024 })).toThrow("extension");
    expect(sanitizeFileName("..\\secret/<demo>.pdf")).toBe("..-secret--demo-.pdf");
  });

  it("renders templates without eval and keeps missing variables safe", () => {
    const content = "Paciente {{patient.fullName}} en {{clinic.name}} - {{missing.value}}";
    expect(extractTemplateVariables(content)).toEqual(["patient.fullName", "clinic.name", "missing.value"]);
    expect(renderTemplate(content, { "patient.fullName": "Paciente Demo", "clinic.name": "Central" })).toBe("Paciente Paciente Demo en Central - ");
    expect(missingCriticalVariables(content, { "patient.fullName": "Paciente Demo" })).toEqual(["clinic.name", "missing.value"]);
  });

  it("protects archived documents and accepted consent state", () => {
    expect(() => assertDocumentEditable("ARCHIVED")).toThrow("archivado");
    expect(() => assertConsentCanChange("ACCEPTED")).toThrow("decision");
    expect(() => assertConsentCanChange("PENDING")).not.toThrow();
  });
});
