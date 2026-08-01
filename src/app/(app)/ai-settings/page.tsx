import { redirect } from "next/navigation";
import { getAISettingsDashboard } from "@/modules/ai/application/ai-settings-service";
import { AISettingsPanel } from "@/modules/ai/presentation/ai-settings-panel";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { prisma } from "@/shared/db/prisma";

export default async function AISettingsPage() {
  let context;
  try {
    context = await requireAuthenticatedContext();
  } catch {
    redirect("/login");
  }
  if (context.tenant.roleCode !== "SUPER_ADMIN") redirect("/access-denied");
  const [data, demoPatient] = await Promise.all([
    getAISettingsDashboard(context.tenant),
    prisma.patient.findFirst({
      where: { organizationId: context.tenant.organizationId, clinicId: context.tenant.clinicId, status: "ACTIVE" },
      select: { id: true }
    })
  ]);
  return <AISettingsPanel data={data} demoPatientId={demoPatient?.id} />;
}
