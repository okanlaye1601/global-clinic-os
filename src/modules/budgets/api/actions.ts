"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import {
  acceptBudget,
  generateBudgetFromTreatmentPlan,
  markBudgetExpired,
  registerBudgetPdfGenerated,
  rejectBudget,
  sendBudget,
  updateBudgetTerms
} from "@/modules/budgets/application/budget-service";
import { resolveRequestId } from "@/shared/logging/request-id";

function termsInput(formData: FormData) {
  return {
    notes: String(formData.get("notes") ?? ""),
    discount: Number(formData.get("discount") ?? 0),
    tax: Number(formData.get("tax") ?? 0),
    expiresAt: String(formData.get("expiresAt") ?? "")
  };
}

export async function generateBudgetFromTreatmentPlanAction(patientId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  const treatmentPlanId = String(formData.get("treatmentPlanId") ?? "");
  const budget = await generateBudgetFromTreatmentPlan(tenant, session.userId, await resolveRequestId(), treatmentPlanId, termsInput(formData));
  revalidatePath(`/patients/${patientId}/budgets`);
  redirect(`/patients/${patientId}/budgets/${budget.id}`);
}

export async function updateBudgetTermsAction(patientId: string, budgetId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  const budget = await updateBudgetTerms(tenant, session.userId, await resolveRequestId(), budgetId, termsInput(formData));
  revalidatePath(`/patients/${patientId}/budgets`);
  redirect(`/patients/${patientId}/budgets/${budget.id}`);
}

export async function sendBudgetAction(patientId: string, budgetId: string) {
  const { session, tenant } = await requireAuthenticatedContext();
  await sendBudget(tenant, session.userId, await resolveRequestId(), budgetId);
  revalidatePath(`/patients/${patientId}/budgets`);
  redirect(`/patients/${patientId}/budgets/${budgetId}`);
}

export async function acceptBudgetAction(patientId: string, budgetId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  const acceptedItemIds = formData.getAll("acceptedItemIds").map(String);
  await acceptBudget(tenant, session.userId, await resolveRequestId(), budgetId, { acceptedItemIds });
  revalidatePath(`/patients/${patientId}/budgets`);
  revalidatePath(`/patients/${patientId}/treatments`);
  redirect(`/patients/${patientId}/budgets/${budgetId}`);
}

export async function rejectBudgetAction(patientId: string, budgetId: string) {
  const { session, tenant } = await requireAuthenticatedContext();
  await rejectBudget(tenant, session.userId, await resolveRequestId(), budgetId);
  revalidatePath(`/patients/${patientId}/budgets`);
  redirect(`/patients/${patientId}/budgets/${budgetId}`);
}

export async function expireBudgetAction(patientId: string, budgetId: string) {
  const { session, tenant } = await requireAuthenticatedContext();
  await markBudgetExpired(tenant, session.userId, await resolveRequestId(), budgetId);
  revalidatePath(`/patients/${patientId}/budgets`);
  redirect(`/patients/${patientId}/budgets/${budgetId}`);
}

export async function registerBudgetPdfGeneratedAction(patientId: string, budgetId: string) {
  const { session, tenant } = await requireAuthenticatedContext();
  await registerBudgetPdfGenerated(tenant, session.userId, await resolveRequestId(), budgetId);
  revalidatePath(`/patients/${patientId}/budgets/${budgetId}`);
  redirect(`/patients/${patientId}/budgets/${budgetId}/pdf`);
}
