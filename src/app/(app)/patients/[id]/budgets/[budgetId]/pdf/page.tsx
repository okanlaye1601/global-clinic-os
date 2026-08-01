import { notFound, redirect } from "next/navigation";
import { getBudget } from "@/modules/budgets/application/budget-service";
import { BudgetPrintable } from "@/modules/budgets/presentation/budget-workspace";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { AccessDeniedError, NotFoundError } from "@/shared/errors/app-error";
import { auditAccessDenied } from "@/shared/rbac/audit-denial";

export default async function BudgetPdfPage({ params }: { params: Promise<{ id: string; budgetId: string }> }) {
  const { session, tenant } = await requireAuthenticatedContext();
  const { budgetId } = await params;
  let budget;
  try {
    budget = await getBudget(tenant, budgetId);
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      await auditAccessDenied(session, tenant, "budgets", error.message);
      redirect("/access-denied");
    }
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
  return <BudgetPrintable budget={budget} />;
}
