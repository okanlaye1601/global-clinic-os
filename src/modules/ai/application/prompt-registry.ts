import type { AICapabilityKey } from "@prisma/client";
import { prisma } from "@/shared/db/prisma";
import { NotFoundError } from "@/shared/errors/app-error";
import type { AIPrompt } from "@/modules/ai/domain/contracts";

export async function getActivePrompt(capability: AICapabilityKey, organizationId?: string, clinicId?: string): Promise<AIPrompt> {
  const prompt = await prisma.aIPromptVersion.findFirst({
    where: {
      capability,
      active: true,
      OR: [
        { organizationId, clinicId },
        { organizationId, clinicId: null },
        { organizationId: null, clinicId: null }
      ]
    },
    orderBy: [{ clinicId: "desc" }, { organizationId: "desc" }, { version: "desc" }]
  });
  if (!prompt) throw new NotFoundError("Prompt activo no encontrado");
  return {
    capability: prompt.capability,
    version: prompt.version,
    systemInstruction: prompt.systemInstruction,
    template: prompt.template,
    allowedVariables: Array.isArray(prompt.allowedVariables) ? prompt.allowedVariables.filter((item): item is string => typeof item === "string") : [],
    outputSchema: prompt.outputSchema && typeof prompt.outputSchema === "object" && !Array.isArray(prompt.outputSchema) ? prompt.outputSchema as Record<string, unknown> : undefined
  };
}

export function renderPromptTemplate(template: string, variables: Record<string, string>) {
  return template.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_match, key: string) => variables[key] ?? "");
}
