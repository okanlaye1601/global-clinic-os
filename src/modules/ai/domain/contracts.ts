import type { AICapabilityKey } from "@prisma/client";
import type { TenantContext } from "@/shared/tenant/tenant-context";

export type AIOutputType = "clinical_suggestion" | "operational_summary" | "document_draft";

export type AICapabilityDefinition = {
  id: AICapabilityKey;
  module: "clinical" | "treatments" | "dashboard" | "documents";
  allowedRoles: string[];
  minimumContext: string[];
  requiresHumanApproval: boolean;
  outputType: AIOutputType;
  enabled: boolean;
  compatibleProviders: string[];
  usageLimit: number;
  activePromptVersion: number;
};

export type AIUserContext = {
  userId: string;
  roleCode: string;
};

export type AIContextPayload = {
  reference: {
    patientId?: string;
    treatmentPlanId?: string;
    documentId?: string;
    dashboardDate?: string;
  };
  summary: Record<string, string | number | boolean | null>;
};

export type AIPrompt = {
  capability: AICapabilityKey;
  version: number;
  systemInstruction: string;
  template: string;
  allowedVariables: string[];
  outputSchema?: Record<string, unknown>;
};

export type AIRequest = {
  capability: AICapabilityKey;
  tenant: TenantContext;
  user: AIUserContext;
  promptVersion: number;
  contextPayload: AIContextPayload;
  outputSchema?: Record<string, unknown>;
  timeoutMs: number;
  metadata: Record<string, string>;
};

export type AIProviderResponse = {
  content: string;
  structuredOutput?: Record<string, unknown>;
  provider: string;
  model: string;
  usage: {
    inputUnits: number;
    outputUnits: number;
    estimatedCost: number;
  };
  latencyMs: number;
  safetyMetadata: Record<string, string | boolean | number>;
  requestId: string;
};

export type AIProviderAdapter = {
  providerKey: string;
  invoke(request: AIRequest): Promise<AIProviderResponse>;
};

export type AIOrchestratorInput = {
  capability: AICapabilityKey;
  tenant: TenantContext;
  user: AIUserContext;
  requestId: string;
  resourceIds?: {
    patientId?: string;
    treatmentPlanId?: string;
    documentId?: string;
  };
  humanInput?: Record<string, string>;
  metadata?: Record<string, string>;
};
