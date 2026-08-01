import { redirect } from "next/navigation";
import { getCurrentCashSession } from "@/modules/payments/application/cash-service";
import { CashWorkspace } from "@/modules/payments/presentation/cash-workspace";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { AccessDeniedError } from "@/shared/errors/app-error";
import { auditAccessDenied } from "@/shared/rbac/audit-denial";
import { PageHeader } from "@/shared/ui/components";

export default async function CashPage() {
  const { session, tenant } = await requireAuthenticatedContext();
  let current;
  try {
    current = await getCurrentCashSession(tenant);
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      await auditAccessDenied(session, tenant, "cash", error.message);
      redirect("/access-denied");
    }
    throw error;
  }

  return (
    <div className="grid">
      <PageHeader eyebrow="Caja" title="Caja operativa" description="Control diario de efectivo y movimientos operativos." />
      <CashWorkspace session={current} />
    </div>
  );
}
