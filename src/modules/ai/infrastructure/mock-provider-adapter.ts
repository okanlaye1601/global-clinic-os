import type { AIProviderAdapter, AIProviderResponse, AIRequest } from "@/modules/ai/domain/contracts";

export class MockProviderAdapter implements AIProviderAdapter {
  providerKey = "mock";

  async invoke(request: AIRequest): Promise<AIProviderResponse> {
    const started = Date.now();
    const label = request.capability.replaceAll("_", " ").toLowerCase();
    const contextKeys = Object.keys(request.contextPayload.summary);
    const structuredOutput = mockStructuredOutput(request.capability, label, contextKeys);
    return {
      content: JSON.stringify(structuredOutput),
      structuredOutput,
      provider: this.providerKey,
      model: "mock-deterministic-v1",
      usage: {
        inputUnits: JSON.stringify(request.contextPayload).length,
        outputUnits: 28,
        estimatedCost: 0
      },
      latencyMs: Date.now() - started,
      safetyMetadata: { deterministic: true, noExternalProvider: true },
      requestId: request.metadata.requestId ?? "mock"
    };
  }
}

export function emptyProviderAdapter(providerKey: string): AIProviderAdapter {
  return {
    providerKey,
    async invoke() {
      throw new Error(`Proveedor ${providerKey} no esta implementado en AI-0`);
    }
  };
}

function mockStructuredOutput(capability: AIRequest["capability"], label: string, contextKeys: string[]) {
  const context = contextKeys.length ? contextKeys.join(", ") : "contexto minimo";
  if (capability === "CLINICAL_SUMMARY") {
    return {
      summary: `Sugerencia IA: resumen simulado para ${label}. Contexto usado: ${context}.`,
      alerts: [],
      recentChanges: [],
      missingInformation: [],
      sourceDateRange: "demo"
    };
  }
  if (capability === "EVOLUTION_DRAFT") {
    return {
      draft: `Sugerencia IA: borrador de evolucion simulado. Contexto usado: ${context}. Requiere revision profesional.`,
      referencedFacts: [],
      warnings: ["Revisar antes de guardar."]
    };
  }
  if (capability === "TREATMENT_EXPLANATION") {
    return {
      explanation: `Sugerencia IA: explicacion simple simulada del tratamiento. Contexto usado: ${context}.`,
      stages: [],
      care: [],
      nextSteps: [],
      disclaimer: "Esta explicacion no reemplaza la consulta profesional."
    };
  }
  if (capability === "DAILY_OPERATIONAL_SUMMARY") {
    return {
      summary: `Sugerencia IA: resumen operativo simulado. Contexto usado: ${context}.`,
      alerts: [],
      priorities: [],
      suggestedReviews: []
    };
  }
  return {
    draft: `Sugerencia IA: borrador documental simulado. Contexto usado: ${context}.`,
    missingVariables: [],
    warnings: ["Revisar antes de emitir."]
  };
}
