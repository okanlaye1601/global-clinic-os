"use server";

import { CashMovementType, PaymentMethodType } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { closeCashSession, createCashMovement, openCashSession } from "@/modules/payments/application/cash-service";
import { cancelPayment, createPayment, registerPaymentReceiptGenerated } from "@/modules/payments/application/payment-service";
import { createPaymentMethod, deactivatePaymentMethod, updatePaymentMethod } from "@/modules/payments/application/payment-method-service";
import { resolveRequestId } from "@/shared/logging/request-id";

function paymentInput(patientId: string, formData: FormData) {
  return {
    patientId,
    budgetId: String(formData.get("budgetId") ?? ""),
    treatmentPlanId: String(formData.get("treatmentPlanId") ?? ""),
    amount: Number(formData.get("amount") ?? 0),
    currency: String(formData.get("currency") ?? "ARS"),
    paymentMethodId: String(formData.get("paymentMethodId") ?? ""),
    reference: String(formData.get("reference") ?? ""),
    notes: String(formData.get("notes") ?? ""),
    paidAt: String(formData.get("paidAt") ?? "")
  };
}

export async function createPaymentAction(patientId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  const payment = await createPayment(tenant, session.userId, await resolveRequestId(), paymentInput(patientId, formData));
  revalidatePath(`/patients/${patientId}/payments`);
  revalidatePath(`/patients/${patientId}/budgets`);
  redirect(`/patients/${patientId}/payments/${payment.id}/receipt`);
}

export async function cancelPaymentAction(patientId: string, paymentId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  await cancelPayment(tenant, session.userId, await resolveRequestId(), paymentId, { reason: String(formData.get("reason") ?? "") });
  revalidatePath(`/patients/${patientId}/payments`);
  redirect(`/patients/${patientId}/payments`);
}

export async function paymentReceiptAction(patientId: string, paymentId: string) {
  const { session, tenant } = await requireAuthenticatedContext();
  await registerPaymentReceiptGenerated(tenant, session.userId, await resolveRequestId(), paymentId);
  redirect(`/patients/${patientId}/payments/${paymentId}/receipt`);
}

export async function openCashSessionAction(formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  await openCashSession(tenant, session.userId, await resolveRequestId(), {
    openingAmount: Number(formData.get("openingAmount") ?? 0),
    notes: String(formData.get("notes") ?? "")
  });
  revalidatePath("/cash");
  redirect("/cash");
}

export async function closeCashSessionAction(cashSessionId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  await closeCashSession(tenant, session.userId, await resolveRequestId(), cashSessionId, {
    closingAmount: Number(formData.get("closingAmount") ?? 0),
    notes: String(formData.get("notes") ?? "")
  });
  revalidatePath("/cash");
  redirect("/cash");
}

export async function createCashMovementAction(cashSessionId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  await createCashMovement(tenant, session.userId, await resolveRequestId(), cashSessionId, {
    type: String(formData.get("type") ?? "INCOME") as CashMovementType,
    amount: Number(formData.get("amount") ?? 0),
    description: String(formData.get("description") ?? "")
  });
  revalidatePath("/cash");
  redirect("/cash");
}

export async function createPaymentMethodAction(formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  await createPaymentMethod(tenant, session.userId, await resolveRequestId(), {
    name: String(formData.get("name") ?? ""),
    type: String(formData.get("type") ?? "OTHER") as PaymentMethodType,
    requiresReference: formData.get("requiresReference") === "on",
    active: true
  });
  revalidatePath("/payment-methods");
  redirect("/payment-methods");
}

export async function updatePaymentMethodAction(methodId: string, formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  await updatePaymentMethod(tenant, session.userId, await resolveRequestId(), methodId, {
    name: String(formData.get("name") ?? ""),
    type: String(formData.get("type") ?? "OTHER") as PaymentMethodType,
    requiresReference: formData.get("requiresReference") === "on",
    active: formData.get("active") === "on"
  });
  revalidatePath("/payment-methods");
  redirect("/payment-methods");
}

export async function deactivatePaymentMethodAction(methodId: string) {
  const { session, tenant } = await requireAuthenticatedContext();
  await deactivatePaymentMethod(tenant, session.userId, await resolveRequestId(), methodId);
  revalidatePath("/payment-methods");
  redirect("/payment-methods");
}
