import type { AICapabilityKey } from "@prisma/client";
import type { AICapabilityDefinition } from "@/modules/ai/domain/contracts";

export const aiCapabilityDefinitions: Record<AICapabilityKey, AICapabilityDefinition> = {
  CLINICAL_SUMMARY: {
    id: "CLINICAL_SUMMARY",
    module: "clinical",
    allowedRoles: ["CLINIC_ADMIN", "PROFESSIONAL"],
    minimumContext: ["patientId", "clinicalRecord"],
    requiresHumanApproval: true,
    outputType: "clinical_suggestion",
    enabled: false,
    compatibleProviders: ["mock"],
    usageLimit: 100,
    activePromptVersion: 1
  },
  EVOLUTION_DRAFT: {
    id: "EVOLUTION_DRAFT",
    module: "clinical",
    allowedRoles: ["CLINIC_ADMIN", "PROFESSIONAL"],
    minimumContext: ["patientId", "recentClinicalNotes"],
    requiresHumanApproval: true,
    outputType: "clinical_suggestion",
    enabled: false,
    compatibleProviders: ["mock"],
    usageLimit: 100,
    activePromptVersion: 1
  },
  TREATMENT_EXPLANATION: {
    id: "TREATMENT_EXPLANATION",
    module: "treatments",
    allowedRoles: ["CLINIC_ADMIN", "PROFESSIONAL"],
    minimumContext: ["patientId", "treatmentPlanId"],
    requiresHumanApproval: true,
    outputType: "clinical_suggestion",
    enabled: false,
    compatibleProviders: ["mock"],
    usageLimit: 100,
    activePromptVersion: 1
  },
  DAILY_OPERATIONAL_SUMMARY: {
    id: "DAILY_OPERATIONAL_SUMMARY",
    module: "dashboard",
    allowedRoles: ["CLINIC_ADMIN"],
    minimumContext: ["dashboardDate"],
    requiresHumanApproval: true,
    outputType: "operational_summary",
    enabled: false,
    compatibleProviders: ["mock"],
    usageLimit: 50,
    activePromptVersion: 1
  },
  DOCUMENT_DRAFT: {
    id: "DOCUMENT_DRAFT",
    module: "documents",
    allowedRoles: ["CLINIC_ADMIN", "PROFESSIONAL"],
    minimumContext: ["patientId", "documentPurpose"],
    requiresHumanApproval: true,
    outputType: "document_draft",
    enabled: false,
    compatibleProviders: ["mock"],
    usageLimit: 100,
    activePromptVersion: 1
  }
};

export function getCapabilityDefinition(capability: AICapabilityKey) {
  return aiCapabilityDefinitions[capability];
}
