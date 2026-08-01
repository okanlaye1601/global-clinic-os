export const patientWorkspaceTabs = [
  { href: "summary", label: "Resumen" },
  { href: "clinical", label: "Historia Clinica" },
  { href: "odontogram", label: "Odontograma" },
  { href: "treatments", label: "Tratamientos" },
  { href: "budgets", label: "Presupuestos" },
  { href: "payments", label: "Pagos" },
  { href: "documents", label: "Documentos" },
  { href: "activity", label: "Actividad" }
] as const;

export type PatientWorkspaceTab = (typeof patientWorkspaceTabs)[number]["href"];

export function patientAgeLabel(createdAt: Date) {
  return `Paciente desde ${createdAt.toLocaleDateString("es-AR", { timeZone: "America/Buenos_Aires" })}`;
}

export function workspaceTabHref(patientId: string, tab: PatientWorkspaceTab) {
  if (tab === "summary") return `/patients/${patientId}`;
  return `/patients/${patientId}/${tab}`;
}

export function isWorkspaceTab(value: string): value is PatientWorkspaceTab {
  return patientWorkspaceTabs.some((tab) => tab.href === value);
}
