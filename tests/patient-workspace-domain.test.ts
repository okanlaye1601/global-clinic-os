import { describe, expect, it } from "vitest";
import { isWorkspaceTab, patientWorkspaceTabs, workspaceTabHref } from "@/modules/patients/domain/patient-workspace";

describe("patient workspace domain", () => {
  it("defines the expected workspace tabs", () => {
    expect(patientWorkspaceTabs.map((tab) => tab.href)).toEqual([
      "summary",
      "clinical",
      "odontogram",
      "treatments",
      "budgets",
      "payments",
      "documents",
      "activity"
    ]);
  });

  it("builds summary and nested tab routes", () => {
    expect(workspaceTabHref("patient_1", "summary")).toBe("/patients/patient_1");
    expect(workspaceTabHref("patient_1", "clinical")).toBe("/patients/patient_1/clinical");
  });

  it("validates workspace tab names", () => {
    expect(isWorkspaceTab("payments")).toBe(true);
    expect(isWorkspaceTab("unknown")).toBe(false);
  });
});
