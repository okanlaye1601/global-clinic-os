"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { usePathname } from "next/navigation";
import { Bot, CheckCircle2, Clock3, Expand, History, Loader2, Minimize2, Send, ShieldAlert, Sparkles, X } from "lucide-react";
import type { AICapabilityKey, AIProviderStatus, AISuggestionStatus, AIUsageOutcome } from "@prisma/client";
import { runContextualCopilotAction } from "@/modules/ai/api/actions";
import {
  availableCopilotIntents,
  copilotActions,
  filterCopilotHistory,
  interpretCopilotInput,
  resolveCopilotContext,
  type CopilotHistoryFilter,
  type CopilotIntent
} from "@/modules/ai/domain/copilot-ui";
import { Badge, Button, EmptyState, IconButton, Skeleton, Textarea } from "@/shared/ui/components";
import { cn } from "@/shared/ui/cn";

export type CopilotShellData = {
  allowed: boolean;
  providers: Array<{ providerKey: string; displayName: string; status: AIProviderStatus; active: boolean }>;
  capabilities: Array<{ capability: AICapabilityKey; enabled: boolean }>;
  recentSuggestions: Array<{
    id: string;
    capability: AICapabilityKey;
    patientId: string | null;
    patientName: string | null;
    provider: string;
    model: string;
    generatedContent: string;
    finalContent: string | null;
    status: AISuggestionStatus;
    usefulness: string | null;
    sharedWithPatient: boolean;
    createdAt: string;
    reviewedAt: string | null;
  }>;
  recentUsage: Array<{
    capability: AICapabilityKey;
    provider: string;
    outcome: AIUsageOutcome;
    latencyMs: number;
    estimatedCost: number;
    createdAt: string;
  }>;
};

export function CopilotLauncher({ data, userRole }: { data: CopilotShellData; userRole: string }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const context = useMemo(() => resolveCopilotContext(pathname), [pathname]);
  const availableIntents = useMemo(() => availableCopilotIntents(context), [context]);
  const enabledCapabilities = new Set(data.capabilities.filter((capability) => capability.enabled).map((capability) => capability.capability));
  const hasEnabledAction = availableIntents.some((intent) => enabledCapabilities.has(copilotActions[intent].capability));
  const openai = data.providers.find((provider) => provider.providerKey === "openai");
  const providerReady = Boolean(openai?.active && openai.status === "ACTIVE");

  if (!data.allowed || !availableIntents.length) return null;

  const state = !providerReady ? "no disponible" : !hasEnabledAction ? "desactivado" : "disponible";

  return (
    <>
      <button
        aria-label={`Abrir Copilot, estado ${state}`}
        className={cn("copilot-launcher", !providerReady && "copilot-launcher-muted", !hasEnabledAction && "copilot-launcher-disabled")}
        onClick={() => setOpen(true)}
        type="button"
      >
        <Bot size={18} aria-hidden="true" />
        <span>Copilot</span>
      </button>
      {open ? (
        <CopilotDrawer
          availableIntents={availableIntents}
          context={context}
          data={data}
          enabledCapabilities={enabledCapabilities}
          onClose={() => setOpen(false)}
          providerReady={providerReady}
          userRole={userRole}
        />
      ) : null}
    </>
  );
}

function CopilotDrawer({
  availableIntents,
  context,
  data,
  enabledCapabilities,
  onClose,
  providerReady,
  userRole
}: {
  availableIntents: CopilotIntent[];
  context: ReturnType<typeof resolveCopilotContext>;
  data: CopilotShellData;
  enabledCapabilities: Set<AICapabilityKey>;
  onClose: () => void;
  providerReady: boolean;
  userRole: string;
}) {
  const [selectedIntent, setSelectedIntent] = useState<CopilotIntent>(availableIntents[0]);
  const [filter, setFilter] = useState<CopilotHistoryFilter>("all");
  const [expanded, setExpanded] = useState(false);
  const [input, setInput] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const action = copilotActions[selectedIntent];
  const scopedSuggestions = data.recentSuggestions.filter((suggestion) => {
    if (!availableIntents.some((intent) => copilotActions[intent].capability === suggestion.capability)) return false;
    if (context.patientId && suggestion.patientId && suggestion.patientId !== context.patientId) return false;
    return true;
  });
  const visibleHistory = filterCopilotHistory(scopedSuggestions, filter);
  const latest = scopedSuggestions[0];
  const patientName = context.patientId ? data.recentSuggestions.find((suggestion) => suggestion.patientId === context.patientId)?.patientName : null;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  function executeIntent(intent: CopilotIntent, extraInput = input) {
    const definition = copilotActions[intent];
    if (!providerReady) {
      setMessage("Copilot no esta disponible temporalmente. Puedes continuar de forma manual.");
      return;
    }
    if (!enabledCapabilities.has(definition.capability)) {
      setMessage("Esta capacidad esta desactivada para la clinica.");
      return;
    }
    if (definition.requiresInput && extraInput.trim().length < 6) {
      setMessage("Agrega un poco mas de contexto antes de generar la sugerencia.");
      return;
    }

    setMessage(null);
    const form = new FormData();
    form.set("intent", intent);
    form.set("pathname", context.pathname);
    if (context.patientId) form.set("patientId", context.patientId);
    if (context.treatmentPlanId) form.set("treatmentPlanId", context.treatmentPlanId);
    form.set("inputText", extraInput);
    startTransition(async () => {
      try {
        await runContextualCopilotAction(form);
        setMessage("Sugerencia generada. Revisa el resultado antes de usarlo.");
      } catch {
        setMessage("No se pudo completar la solicitud de forma segura. Puedes continuar manualmente.");
      }
    });
  }

  function executeInput() {
    const interpreted = interpretCopilotInput(input, context);
    if (!interpreted) {
      setMessage("Esta accion todavia no esta disponible en el Copilot.");
      return;
    }
    setSelectedIntent(interpreted);
    executeIntent(interpreted, input);
  }

  return (
    <div className="copilot-overlay" role="presentation">
      <aside aria-label="Global Clinic Copilot" aria-modal="true" className={cn("copilot-drawer", expanded && "copilot-drawer-expanded")} role="dialog">
        <header className="copilot-header">
          <div>
            <p className="ui-eyebrow">Global Clinic Copilot</p>
            <h2>Asistente contextual</h2>
            <div className="copilot-context-line">
              <CopilotContextBadge label={contextLabel(context.module)} />
              {context.patientId ? <CopilotContextBadge label={`Paciente: ${patientName ?? "activo"}`} /> : null}
              <CopilotUsageBadge data={data} />
            </div>
          </div>
          <div className="copilot-header-actions">
            <IconButton aria-label={expanded ? "Reducir Copilot" : "Expandir Copilot"} onClick={() => setExpanded((value) => !value)} type="button">
              {expanded ? <Minimize2 size={18} /> : <Expand size={18} />}
            </IconButton>
            <IconButton aria-label="Cerrar Copilot" onClick={onClose} type="button">
              <X size={18} />
            </IconButton>
          </div>
        </header>

        <section className="copilot-body">
          <CopilotStatus providerReady={providerReady} enabled={enabledCapabilities.has(action.capability)} processing={isPending} />
          <div className="copilot-greeting">
            <Sparkles size={18} aria-hidden="true" />
            <p>Hola. Puedo ayudarte con acciones seguras para esta pantalla. La IA sugiere; el profesional confirma.</p>
          </div>

          <CopilotQuickActions
            availableIntents={availableIntents}
            enabledCapabilities={enabledCapabilities}
            onRun={executeIntent}
            processing={isPending}
            selectedIntent={selectedIntent}
            setSelectedIntent={setSelectedIntent}
          />

          {isPending ? <CopilotLoadingState /> : null}
          {message ? <CopilotErrorState message={message} /> : null}

          <section className="copilot-section">
            <div className="copilot-section-header">
              <h3>Ultima sugerencia</h3>
              <Badge>{latest ? statusLabel(latest.status) : "Sin resultados"}</Badge>
            </div>
            {latest ? <CopilotSuggestionView suggestion={latest} showTechnical={userRole === "CLINIC_ADMIN" || userRole === "SUPER_ADMIN"} /> : (
              <EmptyState title="Aun no hay sugerencias aqui" description="Ejecuta una accion rapida para ver el resultado en este panel." />
            )}
          </section>

          <CopilotSuggestionHistory filter={filter} items={visibleHistory} setFilter={setFilter} />
        </section>

        <footer className="copilot-footer">
          <label className="field">
            <span>{action.inputLabel ?? "Escribe una instruccion permitida"}</span>
            <Textarea
              aria-label={action.inputLabel ?? "Entrada contextual de Copilot"}
              disabled={isPending}
              maxLength={1200}
              onChange={(event) => setInput(event.target.value)}
              placeholder={action.inputPlaceholder ?? "Ej: Resume esta historia, Resume el dia, Explica este tratamiento..."}
              rows={3}
              value={input}
            />
          </label>
          <div className="copilot-footer-actions">
            <span>{input.length}/1200</span>
            <Button disabled={isPending} onClick={executeInput} type="button">
              {isPending ? <Loader2 size={16} aria-hidden="true" /> : <Send size={16} aria-hidden="true" />} Ejecutar
            </Button>
          </div>
          <p>La IA sugiere. El profesional confirma.</p>
        </footer>
      </aside>
    </div>
  );
}

function CopilotQuickActions({
  availableIntents,
  enabledCapabilities,
  onRun,
  processing,
  selectedIntent,
  setSelectedIntent
}: {
  availableIntents: CopilotIntent[];
  enabledCapabilities: Set<AICapabilityKey>;
  onRun: (intent: CopilotIntent) => void;
  processing: boolean;
  selectedIntent: CopilotIntent;
  setSelectedIntent: (intent: CopilotIntent) => void;
}) {
  return (
    <section className="copilot-section">
      <div className="copilot-section-header">
        <h3>Acciones rapidas</h3>
        <Badge>{availableIntents.length} disponibles</Badge>
      </div>
      <div className="copilot-actions-grid">
        {availableIntents.map((intent) => {
          const action = copilotActions[intent];
          const disabled = processing || !enabledCapabilities.has(action.capability);
          return (
            <button
              className={cn("copilot-action-card", selectedIntent === intent && "copilot-action-card-active")}
              disabled={disabled}
              key={intent}
              onClick={() => {
                setSelectedIntent(intent);
                if (!action.requiresInput) onRun(intent);
              }}
              type="button"
            >
              <Bot size={18} aria-hidden="true" />
              <strong>{action.label}</strong>
              <span>{disabled ? "Desactivada" : action.description}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function CopilotStatus({ providerReady, enabled, processing }: { providerReady: boolean; enabled: boolean; processing: boolean }) {
  if (processing) return <div className="copilot-status copilot-status-processing"><Loader2 size={16} /> Generando sugerencia...</div>;
  if (!providerReady) return <div className="copilot-status copilot-status-warning"><ShieldAlert size={16} /> Proveedor no disponible.</div>;
  if (!enabled) return <div className="copilot-status copilot-status-warning"><ShieldAlert size={16} /> Capacidad desactivada.</div>;
  return <div className="copilot-status copilot-status-ready"><CheckCircle2 size={16} /> Copilot disponible.</div>;
}

function CopilotLoadingState() {
  return (
    <section className="copilot-section" aria-live="polite">
      <div className="copilot-progress">
        <span>Preparando contexto...</span>
        <span>Validando permisos...</span>
        <span>Generando sugerencia...</span>
      </div>
      <Skeleton className="copilot-skeleton" />
      <Skeleton className="copilot-skeleton short" />
    </section>
  );
}

function CopilotErrorState({ message }: { message: string }) {
  return <div className="copilot-error" role="status">{message}</div>;
}

function CopilotSuggestionView({ suggestion, showTechnical }: { suggestion: CopilotShellData["recentSuggestions"][number]; showTechnical: boolean }) {
  return (
    <article className="copilot-suggestion">
      <div className="copilot-suggestion-meta">
        <Badge>Sugerencia generada por IA</Badge>
        <span>{capabilityLabel(suggestion.capability)}</span>
        <span>{new Date(suggestion.createdAt).toLocaleString("es-AR", { timeZone: "America/Buenos_Aires" })}</span>
      </div>
      <p>{suggestion.finalContent ?? suggestion.generatedContent}</p>
      {showTechnical ? <small>{suggestion.provider} / {suggestion.model}</small> : null}
    </article>
  );
}

function CopilotSuggestionHistory({ filter, items, setFilter }: { filter: CopilotHistoryFilter; items: CopilotShellData["recentSuggestions"]; setFilter: (filter: CopilotHistoryFilter) => void }) {
  return (
    <section className="copilot-section">
      <div className="copilot-section-header">
        <h3><History size={16} /> Historial reciente</h3>
      </div>
      <div className="copilot-tabs" role="tablist">
        {(["all", "pending", "accepted", "rejected"] as CopilotHistoryFilter[]).map((item) => (
          <button aria-selected={filter === item} key={item} onClick={() => setFilter(item)} role="tab" type="button">{filterLabel(item)}</button>
        ))}
      </div>
      <div className="copilot-history-list">
        {items.length ? items.map((suggestion) => (
          <article className="copilot-history-item" key={suggestion.id}>
            <strong>{capabilityLabel(suggestion.capability)}</strong>
            <span>{statusLabel(suggestion.status)} - {new Date(suggestion.createdAt).toLocaleDateString("es-AR", { timeZone: "America/Buenos_Aires" })}</span>
          </article>
        )) : <EmptyState title="Sin historial para este contexto" description="Las sugerencias recientes apareceran aqui." />}
      </div>
    </section>
  );
}

function CopilotContextBadge({ label }: { label: string }) {
  return <span className="copilot-context-badge">{label}</span>;
}

function CopilotUsageBadge({ data }: { data: CopilotShellData }) {
  const latest = data.recentUsage[0];
  return (
    <span className="copilot-context-badge">
      <Clock3 size={13} aria-hidden="true" /> {latest ? `${latest.latencyMs} ms` : "Uso listo"}
    </span>
  );
}

function contextLabel(moduleName: ReturnType<typeof resolveCopilotContext>["module"]) {
  const labels = { dashboard: "Dashboard", clinical: "Historia Clinica", treatments: "Tratamientos", documents: "Documentos", other: "Contexto limitado" };
  return labels[moduleName];
}

function capabilityLabel(capability: AICapabilityKey) {
  const labels: Record<AICapabilityKey, string> = {
    CLINICAL_SUMMARY: "Resumen clinico",
    EVOLUTION_DRAFT: "Borrador de evolucion",
    TREATMENT_EXPLANATION: "Explicacion de tratamiento",
    DAILY_OPERATIONAL_SUMMARY: "Resumen del dia",
    DOCUMENT_DRAFT: "Borrador documental"
  };
  return labels[capability];
}

function statusLabel(status: AISuggestionStatus) {
  const labels: Record<AISuggestionStatus, string> = {
    SUGGESTED: "Pendiente",
    ACCEPTED_UNCHANGED: "Aceptada",
    ACCEPTED_MODIFIED: "Modificada",
    REJECTED: "Rechazada"
  };
  return labels[status];
}

function filterLabel(filter: CopilotHistoryFilter) {
  const labels: Record<CopilotHistoryFilter, string> = {
    all: "Todas",
    pending: "Pendientes",
    accepted: "Aceptadas",
    rejected: "Rechazadas"
  };
  return labels[filter];
}
