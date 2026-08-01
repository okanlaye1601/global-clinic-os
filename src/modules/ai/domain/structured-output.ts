import type { AICapabilityKey } from "@prisma/client";
import { AccessDeniedError } from "@/shared/errors/app-error";

const requiredFields: Record<AICapabilityKey, string[]> = {
  CLINICAL_SUMMARY: ["summary", "alerts", "recentChanges", "missingInformation", "sourceDateRange"],
  EVOLUTION_DRAFT: ["draft", "referencedFacts", "warnings"],
  TREATMENT_EXPLANATION: ["explanation", "stages", "care", "nextSteps", "disclaimer"],
  DAILY_OPERATIONAL_SUMMARY: ["summary", "alerts", "priorities", "suggestedReviews"],
  DOCUMENT_DRAFT: ["draft", "missingVariables", "warnings"]
};

export function tryParseStructuredOutput(content: string) {
  const trimmed = content.trim();
  if (!trimmed.startsWith("{")) return null;
  try {
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

export function validateStructuredOutput(capability: AICapabilityKey, output?: Record<string, unknown>) {
  if (!output) return;
  const missing = requiredFields[capability].filter((field) => !(field in output));
  if (missing.length) throw new AccessDeniedError(`Salida IA invalida: faltan campos ${missing.join(", ")}`);
}
