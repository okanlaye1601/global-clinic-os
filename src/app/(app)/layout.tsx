import { redirect } from "next/navigation";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { listAvailableTenants } from "@/modules/tenancy/application/tenant-service";
import { getCopilotShellData } from "@/modules/ai/application/copilot-service";
import { AppShell } from "@/shared/ui/app-shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  let context;
  try {
    context = await requireAuthenticatedContext();
  } catch {
    redirect("/login");
  }

  const [tenants, copilot] = await Promise.all([
    listAvailableTenants(context.session),
    getCopilotShellData(context.tenant)
  ]);
  const active = tenants.find((item) => item.clinicId === context.tenant.clinicId);

  return <AppShell activeTenant={active} copilot={copilot} session={context.session} tenants={tenants}>{children}</AppShell>;
}
