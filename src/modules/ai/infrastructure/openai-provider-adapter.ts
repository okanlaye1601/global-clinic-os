import type { AIProviderAdapter, AIProviderResponse, AIRequest } from "@/modules/ai/domain/contracts";
import { tryParseStructuredOutput } from "@/modules/ai/domain/structured-output";

export class OpenAIProviderUnavailableError extends Error {
  constructor(message = "OpenAI no esta disponible. Configura OPENAI_API_KEY en .env.") {
    super(message);
  }
}

export class OpenAIProviderAdapter implements AIProviderAdapter {
  providerKey = "openai";

  async invoke(request: AIRequest): Promise<AIProviderResponse> {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) throw new OpenAIProviderUnavailableError();

    const model = process.env.OPENAI_MODEL_TEXT || "gpt-4o-mini";
    const timeoutMs = Number(process.env.OPENAI_TIMEOUT_MS || request.timeoutMs || 15000);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    const started = Date.now();
    try {
      const response = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json"
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          input: [
            { role: "system", content: "Responde en espanol claro. No incluyas cadena de pensamiento. Toda salida clinica debe marcarse como Sugerencia IA y requerir revision humana." },
            { role: "user", content: JSON.stringify({ capability: request.capability, promptVersion: request.promptVersion, context: request.contextPayload, schema: request.outputSchema ?? null }) }
          ],
          temperature: 0.2
        })
      });
      if (!response.ok) throw new OpenAIProviderUnavailableError(`OpenAI respondio con estado ${response.status}`);
      const payload = await response.json() as {
        output_text?: string;
        output?: Array<{ content?: Array<{ text?: string; type?: string }>; type?: string }>;
        choices?: Array<{ message?: { content?: string } }>;
        usage?: { input_tokens?: number; output_tokens?: number; total_tokens?: number };
      };
      const content = extractOpenAIText(payload);
      if (!content) throw new OpenAIProviderUnavailableError("OpenAI no devolvio contenido utilizable");
      const inputUnits = payload.usage?.input_tokens ?? JSON.stringify(request.contextPayload).length;
      const outputUnits = payload.usage?.output_tokens ?? content.length;
      return {
        content,
        structuredOutput: tryParseStructuredOutput(content) ?? undefined,
        provider: this.providerKey,
        model,
        usage: {
          inputUnits,
          outputUnits,
          estimatedCost: estimateTextCost(inputUnits, outputUnits)
        },
        latencyMs: Date.now() - started,
        safetyMetadata: { noTrainingRequested: true, chainOfThoughtStored: false },
        requestId: request.metadata.requestId ?? ""
      };
    } catch (error) {
      if (error instanceof OpenAIProviderUnavailableError) throw error;
      if (error instanceof Error && error.name === "AbortError") throw new OpenAIProviderUnavailableError("OpenAI excedio el tiempo maximo configurado");
      throw new OpenAIProviderUnavailableError("OpenAI no pudo completar la solicitud");
    } finally {
      clearTimeout(timeout);
    }
  }
}

function extractOpenAIText(payload: { output_text?: string; output?: Array<{ content?: Array<{ text?: string; type?: string }> }>; choices?: Array<{ message?: { content?: string } }> }) {
  if (payload.output_text?.trim()) return payload.output_text.trim();
  for (const item of payload.output ?? []) {
    for (const content of item.content ?? []) {
      if (content.text?.trim()) return content.text.trim();
    }
  }
  const choiceText = payload.choices?.[0]?.message?.content;
  return choiceText?.trim() || "";
}

function estimateTextCost(inputUnits: number, outputUnits: number) {
  return Number(((inputUnits * 0.00000015) + (outputUnits * 0.0000006)).toFixed(6));
}
