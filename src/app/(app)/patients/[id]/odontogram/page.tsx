import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { DentalFindingCategory, DentalFindingStatus, DentalSurface } from "@prisma/client";
import { createOdontogramEntryAction, deleteOdontogramEntryAction, updateOdontogramEntryAction } from "@/modules/odontogram/api/actions";
import { canManageOdontogram, getOdontogramView } from "@/modules/odontogram/application/odontogram-service";
import { getPatientWorkspaceData } from "@/modules/patients/application/patient-workspace-service";
import { InfoCard, Timeline, WorkspaceLayout } from "@/modules/patients/presentation/workspace";
import {
  adultToothNumbers,
  dentalCategoryLabels,
  dentalStatusLabels,
  dentalStatusStyles,
  dentalSurfaceLabels
} from "@/modules/odontogram/domain/odontogram";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { AccessDeniedError, NotFoundError } from "@/shared/errors/app-error";
import { auditAccessDenied } from "@/shared/rbac/audit-denial";
import { EmptyState } from "@/shared/ui/components";

export default async function OdontogramPage({
  params,
  searchParams
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tooth?: string }>;
}) {
  const { session, tenant } = await requireAuthenticatedContext();
  const { id } = await params;
  const selectedTooth = Number((await searchParams).tooth ?? 16);
  let view;

  try {
    view = await getOdontogramView(tenant, id);
  } catch (error) {
    if (error instanceof AccessDeniedError) {
      await auditAccessDenied(session, tenant, "odontogram", error.message);
      redirect("/access-denied");
    }
    if (error instanceof NotFoundError) notFound();
    throw error;
  }

  const permissions = await canManageOdontogram(tenant);
  const workspaceData = await getPatientWorkspaceData(tenant, session, view.patient.id);
  const activeTooth = adultToothNumbers.includes(selectedTooth as (typeof adultToothNumbers)[number]) ? selectedTooth : 16;
  const entriesByTooth = new Map<number, typeof view.entries>();
  for (const entry of view.entries) {
    entriesByTooth.set(entry.toothNumber, [...(entriesByTooth.get(entry.toothNumber) ?? []), entry]);
  }
  const defaultProfessionalId = view.professionals.find((professional) => professional.id === session.userId)?.id ?? view.professionals[0]?.id ?? "";

  return (
    <WorkspaceLayout
      activeTab="odontogram"
      data={workspaceData}
      inspector={<p className="muted">Pieza activa: {activeTooth}. El inspector contextual queda reservado para lectura asistida posterior.</p>}
    >
      <InfoCard title="Odontograma" action={<Link href={`/patients/${view.patient.id}`}>Volver al resumen</Link>}>
        <div className="workspace-filter-bar">
          <span className="badge">Permanente adulto</span>
          <span className="badge">{view.entries.length} hallazgos activos</span>
          <span className="badge">{permissions.canUpdate ? "Edicion habilitada" : "Solo lectura"}</span>
        </div>
      </InfoCard>

      <section className="panel">
        <h2>Piezas dentales</h2>
        <div className="odontogram-board">
          {adultToothNumbers.map((toothNumber) => {
            const toothEntries = entriesByTooth.get(toothNumber) ?? [];
            const primary = toothEntries[0];
            const color = primary ? dentalStatusStyles[primary.status].color : "#d1d5db";
            return (
              <Link
                className={`tooth ${toothNumber === activeTooth ? "tooth-active" : ""}`}
                href={`/patients/${view.patient.id}/odontogram?tooth=${toothNumber}`}
                key={toothNumber}
                style={{ borderColor: color }}
              >
                <span className="tooth-number">{toothNumber}</span>
                <span className="tooth-symbol" style={{ color }}>{primary ? dentalStatusStyles[primary.status].symbol : ""}</span>
                <span className="tooth-count">{primary?._count.treatmentProcedures ? `${toothEntries.length} T` : toothEntries.length ? toothEntries.length : ""}</span>
              </Link>
            );
          })}
        </div>
      </section>

      <section className="grid grid-2">
        <article className="panel">
          <h2>Pieza {activeTooth}</h2>
          {permissions.canCreate ? (
            <form className="form" action={createOdontogramEntryAction.bind(null, view.patient.id)}>
              <input type="hidden" name="toothNumber" value={activeTooth} />
              <label className="field">
                <span>Cara</span>
                <select name="surface" defaultValue="OCCLUSAL_INCISAL">
                  {Object.values(DentalSurface).map((surface) => <option key={surface} value={surface}>{dentalSurfaceLabels[surface]}</option>)}
                </select>
              </label>
              <label className="field">
                <span>Estado o hallazgo</span>
                <select name="status" defaultValue="OBSERVATION">
                  {Object.values(DentalFindingStatus).map((status) => <option key={status} value={status}>{dentalStatusLabels[status]}</option>)}
                </select>
              </label>
              <label className="field">
                <span>Tipo visual</span>
                <select name="category" defaultValue="EXISTING">
                  {Object.values(DentalFindingCategory).map((category) => <option key={category} value={category}>{dentalCategoryLabels[category]}</option>)}
                </select>
              </label>
              <label className="field">
                <span>Profesional responsable</span>
                <select name="professionalId" defaultValue={defaultProfessionalId} required>
                  {view.professionals.map((professional) => <option key={professional.id} value={professional.id}>{professional.name}</option>)}
                </select>
              </label>
              <label className="field">
                <span>Notas por pieza</span>
                <textarea name="note" rows={4} placeholder="Nota breve sin datos sensibles innecesarios" />
              </label>
              <button className="button" type="submit">Registrar hallazgo</button>
            </form>
          ) : <p className="muted">Solo lectura para tu rol actual.</p>}
        </article>

        <article className="panel">
          <h2>Leyenda</h2>
          <div className="legend-grid">
            {Object.values(DentalFindingStatus).map((status) => (
              <div className="legend-item" key={status}>
                <span className="legend-dot" style={{ background: dentalStatusStyles[status].color }}>{dentalStatusStyles[status].symbol}</span>
                <span>{dentalStatusLabels[status]}</span>
              </div>
            ))}
          </div>
          <div className="legend-grid" style={{ marginTop: 16 }}>
            {Object.values(DentalFindingCategory).map((category) => (
              <div className="legend-item" key={category}>
                <span className={category === "EXISTING" ? "category-existing" : "category-treatment"} />
                <span>{dentalCategoryLabels[category]}</span>
              </div>
            ))}
          </div>
        </article>
      </section>

      <section className="panel">
        <h2>Hallazgos registrados</h2>
        <table className="table">
          <thead>
            <tr>
              <th>Pieza</th>
              <th>Cara</th>
              <th>Estado</th>
              <th>Tipo</th>
              <th>Profesional</th>
              <th>Nota</th>
              <th>Accion</th>
            </tr>
          </thead>
          <tbody>
            {view.entries.length ? view.entries.map((entry) => (
              <tr key={entry.id}>
                {permissions.canUpdate ? (
                  <>
                    <td>
                      <form id={`entry-${entry.id}`} action={updateOdontogramEntryAction.bind(null, view.patient.id, entry.id)} />
                      <input form={`entry-${entry.id}`} name="toothNumber" type="number" defaultValue={entry.toothNumber} min={11} max={48} />
                    </td>
                    <td><select form={`entry-${entry.id}`} name="surface" defaultValue={entry.surface}>{Object.values(DentalSurface).map((surface) => <option key={surface} value={surface}>{dentalSurfaceLabels[surface]}</option>)}</select></td>
                    <td><select form={`entry-${entry.id}`} name="status" defaultValue={entry.status}>{Object.values(DentalFindingStatus).map((status) => <option key={status} value={status}>{dentalStatusLabels[status]}</option>)}</select></td>
                    <td><select form={`entry-${entry.id}`} name="category" defaultValue={entry.category}>{Object.values(DentalFindingCategory).map((category) => <option key={category} value={category}>{dentalCategoryLabels[category]}</option>)}</select></td>
                    <td><select form={`entry-${entry.id}`} name="professionalId" defaultValue={entry.professionalId}>{view.professionals.map((professional) => <option key={professional.id} value={professional.id}>{professional.name}</option>)}</select></td>
                    <td><input form={`entry-${entry.id}`} name="note" defaultValue={entry.note} /></td>
                    <td>
                      <div style={{ display: "flex", gap: 8 }}>
                        <button className="button" form={`entry-${entry.id}`} type="submit">Guardar</button>
                        {permissions.canDelete ? (
                          <form action={deleteOdontogramEntryAction.bind(null, view.patient.id, entry.id)}>
                            <button className="button" type="submit">Eliminar</button>
                          </form>
                        ) : null}
                      </div>
                    </td>
                  </>
                ) : (
                  <>
                    <td>{entry.toothNumber}</td>
                    <td>{dentalSurfaceLabels[entry.surface]}</td>
                    <td>{dentalStatusLabels[entry.status]}</td>
                    <td>{dentalCategoryLabels[entry.category]}</td>
                    <td>{entry.professional.name}</td>
                    <td>{entry.note || "Sin nota"} {entry._count.treatmentProcedures ? <span className="badge">Procedimiento asociado</span> : null}</td>
                    <td className="muted">Solo lectura</td>
                  </>
                )}
              </tr>
            )) : (
              <tr><td colSpan={7}><EmptyState title="Sin hallazgos registrados" description="El odontograma esta listo para registrar el primer hallazgo." /></td></tr>
            )}
          </tbody>
        </table>
      </section>

      <section className="panel">
        <h2>Historial de cambios</h2>
        <table className="table">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Accion</th>
              <th>Usuario</th>
              <th>Resumen</th>
            </tr>
          </thead>
          <tbody>
            {view.history.length ? view.history.map((item) => (
              <tr key={item.id}>
                <td>{item.createdAt.toLocaleString("es-AR", { timeZone: "America/Buenos_Aires" })}</td>
                <td><span className="badge">{item.action}</span></td>
                <td>{item.changedByUser.name}</td>
                <td>{JSON.stringify(item.snapshot)}</td>
              </tr>
            )) : (
              <tr><td colSpan={4} className="muted">Sin historial registrado.</td></tr>
            )}
          </tbody>
        </table>
      </section>
      <InfoCard title="Timeline del odontograma">
        <Timeline items={workspaceData.activity.filter((item) => item.href?.includes("/odontogram"))} emptyTitle="Sin actividad de odontograma reciente" />
      </InfoCard>
    </WorkspaceLayout>
  );
}
