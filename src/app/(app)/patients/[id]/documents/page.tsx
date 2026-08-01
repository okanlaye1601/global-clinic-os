import { notFound, redirect } from "next/navigation";
import { getPatientWorkspaceData } from "@/modules/patients/application/patient-workspace-service";
import { WorkspaceLayout } from "@/modules/patients/presentation/workspace";
import { listPatientDocuments } from "@/modules/documents/application/document-service";
import { listDocumentTemplates } from "@/modules/documents/application/template-service";
import { DocumentWorkspace } from "@/modules/documents/presentation/document-workspace";
import { listPatientAISuggestions } from "@/modules/ai/application/copilot-service";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { AccessDeniedError, NotFoundError } from "@/shared/errors/app-error";
import { auditAccessDenied } from "@/shared/rbac/audit-denial";
import { prisma } from "@/shared/db/prisma";

export default async function PatientDocumentsPage({ params }: { params: Promise<{ id: string }> }) {
  const { session, tenant } = await requireAuthenticatedContext();
  const { id } = await params;
  let data;
  let documents;
  let templates;
  let treatmentPlans;
  let budgets;
  let payments;
  let aiSuggestions;
  try {
    [data, documents, templates, treatmentPlans, budgets, payments, aiSuggestions] = await Promise.all([
      getPatientWorkspaceData(tenant, session, id),
      listPatientDocuments(tenant, id),
      listDocumentTemplates(tenant),
      prisma.treatmentPlan.findMany({ where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, patientId: id }, select: { id: true, name: true } }),
      prisma.budget.findMany({ where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, patientId: id }, select: { id: true, budgetNumber: true, version: true, title: true } }),
      prisma.payment.findMany({ where: { organizationId: tenant.organizationId, clinicId: tenant.clinicId, patientId: id }, select: { id: true, receiptNumber: true } }),
      listPatientAISuggestions(tenant, id, ["DOCUMENT_DRAFT"])
    ]);
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      await auditAccessDenied(session, tenant, "documents", error.message);
      redirect("/access-denied");
    }
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  return (
    <WorkspaceLayout activeTab="documents" data={data}>
      <DocumentWorkspace aiSuggestions={aiSuggestions} budgets={budgets} documents={documents} patientId={id} payments={payments} templates={templates} treatmentPlans={treatmentPlans} />
    </WorkspaceLayout>
  );
}
