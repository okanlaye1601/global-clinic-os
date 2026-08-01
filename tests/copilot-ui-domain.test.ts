import { describe, expect, it } from "vitest";
import { availableCopilotIntents, filterCopilotHistory, interpretCopilotInput, resolveCopilotContext } from "@/modules/ai/domain/copilot-ui";

describe("AI-2 contextual Copilot UI domain", () => {
  it("resolves contextual actions by screen", () => {
    expect(availableCopilotIntents(resolveCopilotContext("/dashboard"))).toEqual(["daily_summary"]);
    expect(availableCopilotIntents(resolveCopilotContext("/patients/patient-1/clinical"))).toEqual(["clinical_summary", "evolution_draft"]);
    expect(availableCopilotIntents(resolveCopilotContext("/patients/patient-1/treatments/plan-1"))).toEqual(["treatment_explanation"]);
    expect(availableCopilotIntents(resolveCopilotContext("/patients/patient-1/documents"))).toEqual(["document_draft"]);
    expect(availableCopilotIntents(resolveCopilotContext("/cash"))).toEqual([]);
  });

  it("keeps free input constrained to supported intents", () => {
    const clinical = resolveCopilotContext("/patients/patient-1/clinical");
    expect(interpretCopilotInput("Resume esta historia", clinical)).toBe("clinical_summary");
    expect(interpretCopilotInput("Ayudame a redactar la evolucion", clinical)).toBe("evolution_draft");
    expect(interpretCopilotInput("Cobra este tratamiento y modifica el pago", clinical)).toBeNull();
  });

  it("does not expose clinical intents on dashboard", () => {
    const dashboard = resolveCopilotContext("/dashboard");
    expect(interpretCopilotInput("Resume el dia", dashboard)).toBe("daily_summary");
    expect(interpretCopilotInput("Redactar evolucion", dashboard)).toBeNull();
  });

  it("filters suggestion history without crossing status buckets", () => {
    const items = [
      { id: "1", status: "SUGGESTED" as const },
      { id: "2", status: "ACCEPTED_UNCHANGED" as const },
      { id: "3", status: "ACCEPTED_MODIFIED" as const },
      { id: "4", status: "REJECTED" as const }
    ];

    expect(filterCopilotHistory(items, "pending").map((item) => item.id)).toEqual(["1"]);
    expect(filterCopilotHistory(items, "accepted").map((item) => item.id)).toEqual(["2", "3"]);
    expect(filterCopilotHistory(items, "rejected").map((item) => item.id)).toEqual(["4"]);
    expect(filterCopilotHistory(items, "all")).toHaveLength(4);
  });
});
