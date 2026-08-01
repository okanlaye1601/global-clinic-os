import { redirect } from "next/navigation";
import { SmartPatientPortal } from "@/modules/patient-portal/presentation/smart-patient-portal";
import { listSharedTreatmentExplanationsForPortal } from "@/modules/ai/application/copilot-service";
import { assertPortalOwnsPatient } from "@/modules/patients/domain/patient-portal";
import { listPatientPortalAppointments } from "@/modules/scheduling/application/appointment-service";
import { listPortalDocuments } from "@/modules/documents/application/document-service";
import { requirePatientPortalSession } from "@/shared/auth/patient-session";
import { prisma } from "@/shared/db/prisma";

export default async function PatientPortalHomePage() {
  let session;
  try {
    session = await requirePatientPortalSession();
  } catch {
    redirect("/portal/login");
  }

  const patient = await prisma.patient.findFirstOrThrow({
    where: {
      id: session.patientId,
      organizationId: session.organizationId,
      clinicId: session.clinicId
    },
    include: { clinic: true }
  });

  assertPortalOwnsPatient(session.patientId, patient.id);

  const [appointments, treatmentPlans, budgets, payments, documents, sharedExplanations] = await Promise.all([
    listPatientPortalAppointments(session),
    prisma.treatmentPlan.findMany({
      where: {
        patientId: session.patientId,
        organizationId: session.organizationId,
        clinicId: session.clinicId
      },
      include: {
        professional: true,
        procedures: {
          include: { professional: true },
          orderBy: { createdAt: "asc" }
        }
      },
      orderBy: { updatedAt: "desc" },
      take: 20
    }),
    prisma.budget.findMany({
      where: {
        patientId: session.patientId,
        organizationId: session.organizationId,
        clinicId: session.clinicId,
        status: { in: ["SENT", "ACCEPTED", "PARTIALLY_ACCEPTED", "REJECTED", "EXPIRED"] }
      },
      include: {
        items: true,
        payments: { where: { status: "COMPLETED" } }
      },
      orderBy: [{ createdAt: "desc" }, { version: "desc" }],
      take: 20
    }),
    prisma.payment.findMany({
      where: {
        patientId: session.patientId,
        organizationId: session.organizationId,
        clinicId: session.clinicId
      },
      include: { paymentMethod: true },
      orderBy: { paidAt: "desc" },
      take: 20
    }),
    listPortalDocuments(session),
    listSharedTreatmentExplanationsForPortal(session)
  ]);

  return (
    <SmartPatientPortal
      appointments={appointments}
      budgets={budgets}
      documents={documents}
      email={session.email}
      patient={patient}
      payments={payments}
      sharedExplanations={sharedExplanations}
      treatmentPlans={treatmentPlans}
    />
  );
}
