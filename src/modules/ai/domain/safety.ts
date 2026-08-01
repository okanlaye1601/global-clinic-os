import { AccessDeniedError } from "@/shared/errors/app-error";
import type { AICapabilityDefinition, AIContextPayload } from "@/modules/ai/domain/contracts";

const forbiddenFinancialActions = ["cobrar", "registrar pago", "anular pago", "emitir factura", "descontar saldo", "alterar importe", "modificar importe"];
const forbiddenClinicalCertainty = ["diagnostico definitivo", "diagnóstico definitivo", "prescribir", "recetar automaticamente", "recetar automáticamente", "tratamiento obligatorio", "dosis de", "tomar cada"];
const forbiddenClinicalActions = ["modificar odontograma", "cambiar odontograma", "crear diagnostico", "crear diagnóstico", "cambiar tratamiento automaticamente"];
const executableSignals = ["<script", "powershell", "cmd.exe", "rm -rf", "DROP TABLE", "curl ", "Invoke-WebRequest"];

export function assertRoleAllowed(definition: AICapabilityDefinition, roleCode: string) {
  if (!definition.allowedRoles.includes(roleCode)) {
    throw new AccessDeniedError("Rol no autorizado para esta capacidad de IA");
  }
}

export function assertContextSufficient(definition: AICapabilityDefinition, context: AIContextPayload) {
  const missing = definition.minimumContext.filter((key) => {
    if (key === "patientId") return !context.reference.patientId;
    if (key === "treatmentPlanId") return !context.reference.treatmentPlanId;
    if (key === "dashboardDate") return !context.reference.dashboardDate;
    return context.summary[key] === undefined || context.summary[key] === null || context.summary[key] === "";
  });
  if (missing.length) throw new AccessDeniedError(`Contexto insuficiente para IA: ${missing.join(", ")}`);
}

export function sanitizeContextSize(context: AIContextPayload, maxCharacters = 6000) {
  const serialized = JSON.stringify(context);
  if (serialized.length > maxCharacters) throw new AccessDeniedError("Contexto excede el tamano permitido para IA");
}

export function validateAIOutput(content: string) {
  const normalized = content.toLowerCase();
  if (!normalized.includes("sugerencia ia")) throw new AccessDeniedError("La salida de IA no contiene marca obligatoria de sugerencia");
  if (forbiddenFinancialActions.some((term) => normalized.includes(term))) throw new AccessDeniedError("La salida de IA intenta ejecutar una accion financiera");
  if (forbiddenClinicalCertainty.some((term) => normalized.includes(term))) throw new AccessDeniedError("La salida de IA contiene afirmaciones clinicas no permitidas");
  if (forbiddenClinicalActions.some((term) => normalized.includes(term))) throw new AccessDeniedError("La salida de IA intenta ejecutar una accion clinica");
  if (executableSignals.some((term) => normalized.includes(term.toLowerCase()))) throw new AccessDeniedError("La salida de IA contiene comandos o codigo ejecutable");
}

export function safeAIMessage(error: unknown) {
  if (error instanceof AccessDeniedError) return error.message;
  return "La solicitud de IA no pudo completarse de forma segura.";
}
