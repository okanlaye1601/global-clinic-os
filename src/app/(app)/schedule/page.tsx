import { redirect } from "next/navigation";
import { AppointmentStatus } from "@prisma/client";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { getSmartAgendaData } from "@/modules/scheduling/application/smart-agenda-service";
import { AgendaFilters, AgendaInspector, AgendaStats, AgendaTimeline, AgendaToolbar, AgendaWorklist, ConsultationFlow } from "@/modules/scheduling/presentation/smart-agenda";
import { AccessDeniedError } from "@/shared/errors/app-error";
import { auditAccessDenied } from "@/shared/rbac/audit-denial";

export default async function SchedulePage({
  searchParams
}: {
  searchParams: Promise<{
    view?: "day" | "week" | "month";
    from?: string;
    professionalId?: string;
    patientId?: string;
    status?: AppointmentStatus;
    selected?: string;
    finish?: string;
  }>;
}) {
  const { session, tenant } = await requireAuthenticatedContext();
  const filters = await searchParams;
  let data;
  try {
    data = await getSmartAgendaData(tenant, session, filters);
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      await auditAccessDenied(session, tenant, "scheduling", error.message);
      redirect("/access-denied");
    }
    throw error;
  }

  return (
    <div className="grid">
      <AgendaToolbar data={data} />
      <AgendaStats data={data} />
      <AgendaFilters data={data} />
      <section className="agenda-layout">
        <AgendaWorklist data={data} />
        <div className="agenda-side">
          <AgendaInspector data={data} />
          <AgendaTimeline data={data} />
        </div>
      </section>
      <ConsultationFlow data={data} />
    </div>
  );
}
