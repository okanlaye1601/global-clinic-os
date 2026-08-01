import type { AICapabilityKey, AISuggestionStatus } from "@prisma/client";

export type CopilotScreenContext = {
  pathname: string;
  patientId?: string;
  treatmentPlanId?: string;
  module: "dashboard" | "clinical" | "treatments" | "documents" | "other";
};

export type CopilotIntent = "daily_summary" | "clinical_summary" | "evolution_draft" | "treatment_explanation" | "document_draft";

export type CopilotActionDefinition = {
  intent: CopilotIntent;
  capability: AICapabilityKey;
  label: string;
  description: string;
  requiresPatient: boolean;
  requiresTreatmentPlan: boolean;
  requiresInput: boolean;
  inputLabel?: string;
  inputPlaceholder?: string;
};

export type CopilotHistoryFilter = "all" | "pending" | "accepted" | "rejected";

export const copilotActions: Record<CopilotIntent, CopilotActionDefinition> = {
  daily_summary: {
    intent: "daily_summary",
    capability: "DAILY_OPERATIONAL_SUMMARY",
    label: "Resumir el dia",
    description: "Genera un resumen operativo agregado para la clinica activa.",
    requiresPatient: false,
    requiresTreatmentPlan: false,
    requiresInput: false
  },
  clinical_summary: {
    intent: "clinical_summary",
    capability: "CLINICAL_SUMMARY",
    label: "Resumir historia",
    description: "Resume la historia clinica del paciente activo.",
    requiresPatient: true,
    requiresTreatmentPlan: false,
    requiresInput: false
  },
  evolution_draft: {
    intent: "evolution_draft",
    capability: "EVOLUTION_DRAFT",
    label: "Redactar evolucion",
    description: "Crea un borrador desde notas breves del profesional.",
    requiresPatient: true,
    requiresTreatmentPlan: false,
    requiresInput: true,
    inputLabel: "Notas breves de la consulta",
    inputPlaceholder: "Ej: Control demo, paciente refiere buena evolucion, se indican cuidados generales..."
  },
  treatment_explanation: {
    intent: "treatment_explanation",
    capability: "TREATMENT_EXPLANATION",
    label: "Explicar tratamiento",
    description: "Prepara una explicacion simple para el paciente.",
    requiresPatient: true,
    requiresTreatmentPlan: true,
    requiresInput: false
  },
  document_draft: {
    intent: "document_draft",
    capability: "DOCUMENT_DRAFT",
    label: "Mejorar documento",
    description: "Mejora claridad y tono de un borrador documental.",
    requiresPatient: true,
    requiresTreatmentPlan: false,
    requiresInput: true,
    inputLabel: "Borrador o ajuste deseado",
    inputPlaceholder: "Pega un texto demo o indica el tono. No uses datos clinicos reales."
  }
};

export function resolveCopilotContext(pathname: string): CopilotScreenContext {
  const patientMatch = pathname.match(/^\/patients\/([^/]+)/);
  const treatmentMatch = pathname.match(/^\/patients\/([^/]+)\/treatments\/([^/]+)/);
  const patientId = patientMatch?.[1];
  const treatmentPlanId = treatmentMatch?.[2];

  if (pathname.startsWith("/dashboard")) return { pathname, module: "dashboard" };
  if (pathname.includes("/clinical") && patientId) return { pathname, module: "clinical", patientId };
  if (pathname.includes("/treatments") && patientId) return { pathname, module: "treatments", patientId, treatmentPlanId };
  if (pathname.includes("/documents") && patientId) return { pathname, module: "documents", patientId };
  return { pathname, module: "other", patientId, treatmentPlanId };
}

export function availableCopilotIntents(context: CopilotScreenContext): CopilotIntent[] {
  if (context.module === "dashboard") return ["daily_summary"];
  if (context.module === "clinical") return ["clinical_summary", "evolution_draft"];
  if (context.module === "treatments" && context.treatmentPlanId) return ["treatment_explanation"];
  if (context.module === "documents") return ["document_draft"];
  return [];
}

export function interpretCopilotInput(input: string, context: CopilotScreenContext): CopilotIntent | null {
  const normalized = input.trim().toLowerCase();
  const allowed = availableCopilotIntents(context);
  const has = (terms: string[]) => terms.some((term) => normalized.includes(term));

  const candidates: Array<[CopilotIntent, string[]]> = [
    ["clinical_summary", ["resume esta historia", "resumir historia", "resumen clinico", "historia"]],
    ["evolution_draft", ["redactar evolucion", "redacta evolucion", "ayudame a redactar", "evolucion"]],
    ["treatment_explanation", ["explica", "tratamiento", "paciente"]],
    ["daily_summary", ["resume el dia", "resumen del dia", "dia"]],
    ["document_draft", ["mejora", "documento", "borrador", "simplifica"]]
  ];

  return candidates.find(([intent, terms]) => allowed.includes(intent) && has(terms))?.[0] ?? null;
}

export function filterCopilotHistory<T extends { status: AISuggestionStatus }>(items: T[], filter: CopilotHistoryFilter) {
  if (filter === "pending") return items.filter((item) => item.status === "SUGGESTED");
  if (filter === "accepted") return items.filter((item) => item.status === "ACCEPTED_MODIFIED" || item.status === "ACCEPTED_UNCHANGED");
  if (filter === "rejected") return items.filter((item) => item.status === "REJECTED");
  return items;
}
