import { Bot, FlaskConical, Gauge, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { toggleAICapabilityAction, updateAIProviderAction, runInternalAITestAction, reviewAISuggestionAction } from "@/modules/ai/api/actions";
import { Badge, Button, Card, PageHeader, StatusBadge } from "@/shared/ui/components";

type SettingsData = Awaited<ReturnType<typeof import("@/modules/ai/application/ai-settings-service").getAISettingsDashboard>>;

export function AISettingsPanel({ data, demoPatientId }: { data: SettingsData; demoPatientId?: string }) {
  const mockProvider = data.providers.find((provider) => provider.providerKey === "mock");
  return (
    <div className="grid" style={{ gap: 16 }}>
      <PageHeader
        eyebrow="AI-0"
        title="AI Clinical Copilot"
        description="Fundacion tecnica multi-provider. Sin capacidades clinicas visibles para usuarios finales."
        action={<Badge>{mockProvider?.active ? "Mock operativo" : "IA en espera"}</Badge>}
      />

      <section className="grid grid-4">
        <Card className="ui-stat-card"><div className="ui-stat-icon"><Bot size={20} /></div><div><p className="ui-stat-label">Proveedores</p><strong className="ui-stat-value">{data.providers.length}</strong><p className="ui-stat-hint">solo Mock operativo</p></div></Card>
        <Card className="ui-stat-card"><div className="ui-stat-icon"><SlidersHorizontal size={20} /></div><div><p className="ui-stat-label">Capacidades</p><strong className="ui-stat-value">{data.capabilities.length}</strong><p className="ui-stat-hint">declaradas AI-0</p></div></Card>
        <Card className="ui-stat-card"><div className="ui-stat-icon"><Gauge size={20} /></div><div><p className="ui-stat-label">Uso simulado</p><strong className="ui-stat-value">{data.usage.length}</strong><p className="ui-stat-hint">registros recientes</p></div></Card>
        <Card className="ui-stat-card"><div className="ui-stat-icon"><ShieldCheck size={20} /></div><div><p className="ui-stat-label">Sugerencias</p><strong className="ui-stat-value">{data.suggestions.length}</strong><p className="ui-stat-hint">requieren humano</p></div></Card>
      </section>

      <section className="ai-settings-grid">
        <Card>
          <h2>Capacidades</h2>
          <div className="grid">
            {data.capabilities.map((capability) => (
              <article className="ai-settings-row" key={capability.id}>
                <div>
                  <strong>{capability.capability}</strong>
                  <p className="muted">{capability.module} · prompt v{capability.activePromptVersion ?? 1} · aprobacion humana requerida</p>
                </div>
                <StatusBadge status={capability.enabled ? "ACTIVE" : "INACTIVE"} />
                <form action={toggleAICapabilityAction}>
                  <input name="capability" type="hidden" value={capability.capability} />
                  <input name="enabled" type="hidden" value={String(!capability.enabled)} />
                  <Button size="sm" variant="secondary" type="submit">{capability.enabled ? "Desactivar" : "Activar demo"}</Button>
                </form>
              </article>
            ))}
          </div>
        </Card>

        <Card>
          <h2>Proveedores</h2>
          <div className="grid">
            {data.providers.map((provider) => (
              <article className="ai-settings-row" key={provider.id}>
                <div>
                  <strong>{provider.displayName}</strong>
                  <p className="muted">{provider.providerKey} · {provider.configurationReference ?? "sin secreto configurado"}</p>
                </div>
                <StatusBadge status={provider.status} />
                <form action={updateAIProviderAction} className="ai-settings-inline-form">
                  <input name="providerKey" type="hidden" value={provider.providerKey} />
                  <input name="status" type="hidden" value={provider.providerKey === "mock" && !provider.active ? "ACTIVE" : provider.status} />
                  <input name="active" type="hidden" value={String(provider.providerKey === "mock" ? !provider.active : provider.active)} />
                  <Button size="sm" variant="secondary" type="submit">{provider.providerKey === "mock" && !provider.active ? "Activar" : "Actualizar"}</Button>
                </form>
              </article>
            ))}
          </div>
        </Card>
      </section>

      <section className="ai-settings-grid">
        <Card>
          <h2>Solicitud interna de prueba</h2>
          <p className="muted">Ejecuta solo MockProvider. No conecta proveedores reales ni escribe datos clinicos finales.</p>
          <form action={runInternalAITestAction} className="form">
            <label className="field">
              <span>Capacidad</span>
              <select name="capability" defaultValue="CLINICAL_SUMMARY">
                {data.capabilities.map((capability) => <option key={capability.id} value={capability.capability}>{capability.capability}</option>)}
              </select>
            </label>
            <input name="patientId" type="hidden" value={demoPatientId ?? ""} />
            <Button type="submit"><FlaskConical size={16} /> Ejecutar prueba interna</Button>
          </form>
        </Card>

        <Card>
          <h2>Prompts activos</h2>
          <div className="grid">
            {data.prompts.filter((prompt) => prompt.active).map((prompt) => (
              <article className="template-row" key={prompt.id}>
                <strong>{prompt.capability} v{prompt.version}</strong>
                <p className="muted">{prompt.name}</p>
              </article>
            ))}
          </div>
        </Card>
      </section>

      <section className="ai-settings-grid">
        <Card>
          <h2>Sugerencias recientes</h2>
          <div className="grid">
            {data.suggestions.length ? data.suggestions.map((suggestion) => (
              <article className="ai-settings-suggestion" key={suggestion.id}>
                <div>
                  <strong>{suggestion.capability}</strong>
                  <p className="muted">{suggestion.status} · {suggestion.provider}/{suggestion.model}</p>
                  <p>{suggestion.generatedContent}</p>
                </div>
                {suggestion.status === "SUGGESTED" ? (
                  <div className="patient-admin-actions">
                    <form action={reviewAISuggestionAction}><input name="suggestionId" type="hidden" value={suggestion.id} /><input name="status" type="hidden" value="ACCEPTED_UNCHANGED" /><Button size="sm" variant="secondary" type="submit">Aceptar</Button></form>
                    <form action={reviewAISuggestionAction}><input name="suggestionId" type="hidden" value={suggestion.id} /><input name="status" type="hidden" value="REJECTED" /><Button size="sm" variant="ghost" type="submit">Rechazar</Button></form>
                  </div>
                ) : null}
              </article>
            )) : <p className="muted">Sin sugerencias recientes.</p>}
          </div>
        </Card>

        <Card>
          <h2>Uso y auditoria</h2>
          <div className="grid">
            {data.usage.slice(0, 6).map((usage) => (
              <p key={usage.id}><strong>{usage.capability}</strong> · {usage.outcome} · {usage.provider} · {usage.latencyMs}ms</p>
            ))}
            {data.audit.slice(0, 6).map((event) => (
              <p key={event.id} className="muted">{event.action} · {event.createdAt.toLocaleString("es-AR", { timeZone: "America/Buenos_Aires" })}</p>
            ))}
          </div>
        </Card>
      </section>
    </div>
  );
}
