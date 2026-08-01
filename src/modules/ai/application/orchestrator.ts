import { prisma } from "@/shared/db/prisma";
import { AccessDeniedError, AppError } from "@/shared/errors/app-error";
import { appendAuditEvent } from "@/modules/audit/application/audit-service";
import { writeTechnicalLog } from "@/shared/logging/logger";
import { getCapabilityDefinition } from "@/modules/ai/domain/capabilities";
import { assertProviderAllowed } from "@/modules/ai/domain/feature-flags";
import { assertContextSufficient, assertRoleAllowed, safeAIMessage, sanitizeContextSize, validateAIOutput } from "@/modules/ai/domain/safety";
import { validateStructuredOutput } from "@/modules/ai/domain/structured-output";
import type { AIOrchestratorInput } from "@/modules/ai/domain/contracts";
import { buildAIContext } from "@/modules/ai/application/context-builder";
import { resolveFeatureFlag } from "@/modules/ai/application/feature-flag-service";
import { getActivePrompt } from "@/modules/ai/application/prompt-registry";
import { adapterForProvider, resolveAIProvider } from "@/modules/ai/application/provider-registry";
import { createAISuggestion } from "@/modules/ai/application/suggestion-service";
import { assertUsageAllowed, recordAIUsage } from "@/modules/ai/application/usage-metering";

export async function runAIOrchestrator(input: AIOrchestratorInput) {
  const started = Date.now();
  const definition = getCapabilityDefinition(input.capability);
  try {
    const capability = await prisma.aICapability.findUnique({ where: { capability: input.capability } });
    if (!capability || !capability.enabled) throw new AccessDeniedError("Capacidad IA deshabilitada");
    assertRoleAllowed(definition, input.user.roleCode);

    const flag = await resolveFeatureFlag(input.tenant, input.capability, definition.module);
    if (!flag.enabled) throw new AccessDeniedError("IA deshabilitada por feature flag");
    assertProviderAllowed(flag.providerPrimary, flag.providerForbidden);

    const usage = await assertUsageAllowed(input.tenant, input.capability);
    if ("allowed" in usage && !usage.allowed) throw new AccessDeniedError("Limite duro de IA excedido");

    const provider = await resolveAIProvider(flag.providerPrimary);
    const prompt = await getActivePrompt(input.capability, input.tenant.organizationId, input.tenant.clinicId);
    const context = await buildAIContext({ capability: input.capability, tenant: input.tenant, user: input.user, resourceIds: input.resourceIds, humanInput: input.humanInput });
    assertContextSufficient(definition, context);
    sanitizeContextSize(context);

    await appendAuditEvent({
      action: "AI_REQUESTED",
      actorUserId: input.user.userId,
      organizationId: input.tenant.organizationId,
      clinicId: input.tenant.clinicId,
      requestId: input.requestId,
      module: "ai",
      metadata: { capability: input.capability, provider: provider.providerKey, resourceIds: input.resourceIds ?? {} }
    });

    const response = await adapterForProvider(provider.providerKey).invoke({
      capability: input.capability,
      tenant: input.tenant,
      user: input.user,
      promptVersion: prompt.version,
      contextPayload: context,
      outputSchema: prompt.outputSchema,
      timeoutMs: 15000,
      metadata: { ...(input.metadata ?? {}), requestId: input.requestId }
    });
    validateAIOutput(response.content);
    validateStructuredOutput(input.capability, response.structuredOutput);

    const suggestion = await createAISuggestion({
      tenant: input.tenant,
      patientId: context.reference.patientId,
      capability: input.capability,
      provider: response.provider,
      model: response.model,
      promptVersion: prompt.version,
      contextReference: context.reference,
      generatedContent: response.content,
      requestedById: input.user.userId,
      sourceInput: input.humanInput
    });

    await recordAIUsage({
      tenant: input.tenant,
      userId: input.user.userId,
      capability: input.capability,
      provider: response.provider,
      model: response.model,
      inputUnits: response.usage.inputUnits,
      outputUnits: response.usage.outputUnits,
      estimatedCost: response.usage.estimatedCost,
      latencyMs: response.latencyMs,
      outcome: "SUCCESS",
      suggestionId: suggestion.id
    });
    await appendAuditEvent({
      action: "AI_GENERATED",
      actorUserId: input.user.userId,
      organizationId: input.tenant.organizationId,
      clinicId: input.tenant.clinicId,
      requestId: input.requestId,
      module: "ai",
      metadata: { capability: input.capability, suggestionId: suggestion.id, provider: response.provider, model: response.model }
    });
    await writeTechnicalLog({
      level: "INFO",
      requestId: input.requestId,
      userId: input.user.userId,
      organizationId: input.tenant.organizationId,
      clinicId: input.tenant.clinicId,
      module: "ai",
      message: "AI request completed",
      durationMs: Date.now() - started,
      result: "success",
      metadata: { provider: response.provider, model: response.model, capability: input.capability, outcome: "success" }
    });
    return { suggestion, response };
  } catch (error) {
    const reason = safeAIMessage(error);
    const providerUnavailable = reason.includes("OpenAI") || reason.includes("Proveedor IA");
    const action = providerUnavailable ? "AI_PROVIDER_UNAVAILABLE" : error instanceof AccessDeniedError ? "AI_BLOCKED" : "AI_FAILED";
    await appendAuditEvent({
      action,
      actorUserId: input.user.userId,
      organizationId: input.tenant.organizationId,
      clinicId: input.tenant.clinicId,
      requestId: input.requestId,
      module: "ai",
      metadata: { capability: input.capability, reason }
    }).catch(() => undefined);
    await recordAIUsage({
      tenant: input.tenant,
      userId: input.user.userId,
      capability: input.capability,
      provider: "none",
      model: "none",
      inputUnits: 0,
      outputUnits: 0,
      estimatedCost: 0,
      latencyMs: Date.now() - started,
      outcome: error instanceof AccessDeniedError ? "BLOCKED" : "ERROR",
      errorCategory: error instanceof AppError ? error.code : "AI_PROVIDER_ERROR"
    }).catch(() => undefined);
    throw error;
  }
}
