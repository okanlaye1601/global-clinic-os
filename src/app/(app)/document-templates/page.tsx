import { ClinicalDocumentCategory } from "@prisma/client";
import { redirect } from "next/navigation";
import { createTemplateAction, deactivateTemplateAction, duplicateTemplateAction, updateTemplateAction } from "@/modules/documents/api/actions";
import { listDocumentTemplates } from "@/modules/documents/application/template-service";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { AccessDeniedError } from "@/shared/errors/app-error";
import { auditAccessDenied } from "@/shared/rbac/audit-denial";
import { Badge, Card, PageHeader } from "@/shared/ui/components";

export default async function DocumentTemplatesPage() {
  const { session, tenant } = await requireAuthenticatedContext();
  let templates;
  try {
    templates = await listDocumentTemplates(tenant, true);
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      await auditAccessDenied(session, tenant, "documentTemplates", error.message);
      redirect("/access-denied");
    }
    throw error;
  }

  return (
    <div className="grid">
      <PageHeader eyebrow="Configuracion" title="Plantillas documentales" description="Textos seguros para consentimientos, certificados e indicaciones." />
      <section className="dashboard-grid">
        <Card>
          <h2>Nueva plantilla</h2>
          <TemplateForm action={createTemplateAction} />
        </Card>
        <Card>
          <h2>Plantillas</h2>
          <div className="grid">
            {templates.map((template) => (
              <form className="template-row" action={updateTemplateAction.bind(null, template.id)} key={template.id}>
                <input name="name" defaultValue={template.name} />
                <select name="category" defaultValue={template.category}>{Object.values(ClinicalDocumentCategory).map((category) => <option key={category} value={category}>{category}</option>)}</select>
                <textarea name="description" defaultValue={template.description ?? ""} />
                <textarea name="content" defaultValue={template.content} />
                <label><input name="active" type="checkbox" defaultChecked={template.active} /> Activa</label>
                <Badge>{template.active ? "Activa" : "Inactiva"}</Badge>
                <button className="ui-button ui-button-secondary ui-button-sm" type="submit">Guardar</button>
                <button className="ui-button ui-button-secondary ui-button-sm" formAction={duplicateTemplateAction.bind(null, template.id)} type="submit">Duplicar</button>
                <button className="ui-button ui-button-ghost ui-button-sm" formAction={deactivateTemplateAction.bind(null, template.id)} type="submit">Desactivar</button>
              </form>
            ))}
          </div>
        </Card>
      </section>
    </div>
  );
}

function TemplateForm({ action }: { action: (formData: FormData) => Promise<void> }) {
  return (
    <form className="form" action={action}>
      <input name="name" placeholder="Nombre" required />
      <select name="category" defaultValue="INFORMED_CONSENT">{Object.values(ClinicalDocumentCategory).map((category) => <option key={category} value={category}>{category}</option>)}</select>
      <textarea name="description" placeholder="Descripcion" />
      <textarea name="content" placeholder="Contenido con variables {{patient.fullName}}, {{clinic.name}}, {{currentDate}}" required />
      <label className="checkbox-row"><input name="active" type="checkbox" defaultChecked /> Activa</label>
      <button className="ui-button ui-button-primary" type="submit">Crear plantilla</button>
    </form>
  );
}
