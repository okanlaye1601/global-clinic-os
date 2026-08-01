import { afterEach, describe, expect, it, vi } from "vitest";
import { AccessDeniedError } from "@/shared/errors/app-error";
import { validateAIOutput } from "@/modules/ai/domain/safety";
import { tryParseStructuredOutput, validateStructuredOutput } from "@/modules/ai/domain/structured-output";
import { OpenAIProviderAdapter, OpenAIProviderUnavailableError } from "@/modules/ai/infrastructure/openai-provider-adapter";

describe("AI-1 text copilot", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    delete process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_MODEL_TEXT;
    delete process.env.OPENAI_TIMEOUT_MS;
  });

  it("keeps OpenAI unavailable without a local API key", async () => {
    const previous = process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    const adapter = new OpenAIProviderAdapter();

    await expect(adapter.invoke({
      capability: "CLINICAL_SUMMARY",
      tenant: { organizationId: "org", clinicId: "clinic", membershipId: "member", roleCode: "CLINIC_ADMIN" },
      user: { userId: "user", roleCode: "CLINIC_ADMIN" },
      promptVersion: 2,
      contextPayload: { reference: { patientId: "patient" }, summary: { allergies: "none" } },
      timeoutMs: 10,
      metadata: { requestId: "test" }
    })).rejects.toBeInstanceOf(OpenAIProviderUnavailableError);

    process.env.OPENAI_API_KEY = previous;
  });

  it("normalizes valid OpenAI responses and usage", async () => {
    process.env.OPENAI_API_KEY = "test-key";
    process.env.OPENAI_MODEL_TEXT = "test-model";
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: true,
      json: async () => ({
        output_text: "{\"summary\":\"Sugerencia IA: control demo\",\"alerts\":[],\"recentChanges\":[],\"missingInformation\":[],\"sourceDateRange\":\"2026-07\"}",
        usage: { input_tokens: 12, output_tokens: 20 }
      })
    })));

    const adapter = new OpenAIProviderAdapter();
    const result = await adapter.invoke({
      capability: "CLINICAL_SUMMARY",
      tenant: { organizationId: "org", clinicId: "clinic", membershipId: "member", roleCode: "CLINIC_ADMIN" },
      user: { userId: "user", roleCode: "CLINIC_ADMIN" },
      promptVersion: 2,
      contextPayload: { reference: { patientId: "patient" }, summary: { allergies: "none" } },
      timeoutMs: 10,
      metadata: { requestId: "test" }
    });

    expect(result.provider).toBe("openai");
    expect(result.model).toBe("test-model");
    expect(result.usage.inputUnits).toBe(12);
    expect(result.usage.outputUnits).toBe(20);
    expect(result.structuredOutput).toMatchObject({ summary: "Sugerencia IA: control demo" });
  });

  it("maps OpenAI provider errors and timeouts to unavailable", async () => {
    process.env.OPENAI_API_KEY = "test-key";
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 503 })));
    const adapter = new OpenAIProviderAdapter();
    const request = {
      capability: "CLINICAL_SUMMARY" as const,
      tenant: { organizationId: "org", clinicId: "clinic", membershipId: "member", roleCode: "CLINIC_ADMIN" },
      user: { userId: "user", roleCode: "CLINIC_ADMIN" },
      promptVersion: 2,
      contextPayload: { reference: { patientId: "patient" }, summary: { allergies: "none" } },
      timeoutMs: 10,
      metadata: { requestId: "test" }
    };

    await expect(adapter.invoke(request)).rejects.toBeInstanceOf(OpenAIProviderUnavailableError);
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw Object.assign(new Error("aborted"), { name: "AbortError" });
    }));
    await expect(adapter.invoke(request)).rejects.toBeInstanceOf(OpenAIProviderUnavailableError);
  });

  it("rejects invalid structured OpenAI output before persistence", () => {
    const output = tryParseStructuredOutput("{\"summary\":\"Sugerencia IA sin campos requeridos\"}");
    expect(() => validateStructuredOutput("CLINICAL_SUMMARY", output ?? undefined)).toThrow(AccessDeniedError);
  });

  it("validates structured outputs per capability", () => {
    const output = tryParseStructuredOutput('{"summary":"Sugerencia IA: texto","alerts":[],"recentChanges":[],"missingInformation":[],"sourceDateRange":"2026-07"}');
    expect(() => validateStructuredOutput("CLINICAL_SUMMARY", output ?? undefined)).not.toThrow();
    expect(() => validateStructuredOutput("EVOLUTION_DRAFT", output ?? undefined)).toThrow(AccessDeniedError);
  });

  it("blocks autonomous diagnosis, prescriptions, odontogram changes and financial actions", () => {
    expect(() => validateAIOutput("Sugerencia IA: diagnostico definitivo confirmado")).toThrow(AccessDeniedError);
    expect(() => validateAIOutput("Sugerencia IA: dosis de medicamento cada 8 horas")).toThrow(AccessDeniedError);
    expect(() => validateAIOutput("Sugerencia IA: modificar odontograma automaticamente")).toThrow(AccessDeniedError);
    expect(() => validateAIOutput("Sugerencia IA: alterar importe y registrar pago")).toThrow(AccessDeniedError);
  });
});
