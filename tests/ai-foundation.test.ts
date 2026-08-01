import { describe, expect, it } from "vitest";
import { AccessDeniedError } from "@/shared/errors/app-error";
import { getCapabilityDefinition } from "@/modules/ai/domain/capabilities";
import { assertProviderAllowed, resolveAIFlag } from "@/modules/ai/domain/feature-flags";
import { assertContextSufficient, assertRoleAllowed, sanitizeContextSize, validateAIOutput } from "@/modules/ai/domain/safety";
import { evaluateUsageLimit } from "@/modules/ai/domain/usage";
import { MockProviderAdapter } from "@/modules/ai/infrastructure/mock-provider-adapter";

describe("AI-0 foundation", () => {
  it("declares initial capabilities disabled by default", () => {
    expect(getCapabilityDefinition("CLINICAL_SUMMARY").enabled).toBe(false);
    expect(getCapabilityDefinition("DOCUMENT_DRAFT").requiresHumanApproval).toBe(true);
  });

  it("blocks unauthorized roles and insufficient context", () => {
    const definition = getCapabilityDefinition("CLINICAL_SUMMARY");
    expect(() => assertRoleAllowed(definition, "RECEPTION")).toThrow(AccessDeniedError);
    expect(() => assertContextSufficient(definition, { reference: {}, summary: { clinicalRecord: "available" } })).toThrow(AccessDeniedError);
  });

  it("resolves hierarchical flags with the most specific level", () => {
    const flag = resolveAIFlag([
      { level: "GLOBAL", mode: "DISABLED", providerPrimary: "mock", providerSecondary: null, providerForbidden: [] },
      { level: "CAPABILITY", mode: "ENABLED", providerPrimary: "mock", providerSecondary: null, providerForbidden: ["openai"] }
    ]);

    expect(flag.enabled).toBe(true);
    expect(() => assertProviderAllowed("openai", flag.providerForbidden)).toThrow("Proveedor prohibido");
  });

  it("blocks unsafe output and accepts marked suggestions", () => {
    expect(() => validateAIOutput("Sugerencia IA: texto seguro para revision humana.")).not.toThrow();
    expect(() => validateAIOutput("Diagnostico definitivo y prescribir automaticamente")).toThrow(AccessDeniedError);
    expect(() => validateAIOutput("Sugerencia IA: registrar pago del paciente")).toThrow(AccessDeniedError);
    expect(() => validateAIOutput("Sugerencia IA: <script>alert(1)</script>")).toThrow(AccessDeniedError);
  });

  it("enforces context size and usage limits", () => {
    expect(() => sanitizeContextSize({ reference: {}, summary: { text: "x".repeat(10) } }, 100)).not.toThrow();
    expect(() => sanitizeContextSize({ reference: {}, summary: { text: "x".repeat(200) } }, 100)).toThrow(AccessDeniedError);
    expect(evaluateUsageLimit({ currentRequests: 5, softLimit: 10, hardLimit: 20 }).level).toBe("ok");
    expect(evaluateUsageLimit({ currentRequests: 10, softLimit: 10, hardLimit: 20 }).level).toBe("soft");
    expect(evaluateUsageLimit({ currentRequests: 20, softLimit: 10, hardLimit: 20 }).allowed).toBe(false);
  });

  it("returns deterministic mock provider suggestions", async () => {
    const adapter = new MockProviderAdapter();
    const response = await adapter.invoke({
      capability: "CLINICAL_SUMMARY",
      tenant: { organizationId: "org", clinicId: "clinic", membershipId: "membership", roleCode: "CLINIC_ADMIN" },
      user: { userId: "user", roleCode: "CLINIC_ADMIN" },
      promptVersion: 1,
      contextPayload: { reference: { patientId: "patient" }, summary: { clinicalRecord: "available" } },
      timeoutMs: 1000,
      metadata: { requestId: "test" }
    });

    expect(response.provider).toBe("mock");
    expect(response.model).toBe("mock-deterministic-v1");
    expect(response.content).toContain("Sugerencia IA");
  });
});
