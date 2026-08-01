import type { AIFeatureFlagLevel, AIFeatureFlagMode } from "@prisma/client";

export type AIFlagLike = {
  level: AIFeatureFlagLevel;
  mode: AIFeatureFlagMode;
  providerPrimary: string | null;
  providerSecondary: string | null;
  providerForbidden: unknown;
  updatedAt?: Date;
};

const levelWeight: Record<AIFeatureFlagLevel, number> = {
  GLOBAL: 0,
  ORGANIZATION: 1,
  CLINIC: 2,
  MODULE: 3,
  CAPABILITY: 4,
  PROVIDER: 5
};

export function resolveAIFlag(flags: AIFlagLike[]) {
  const resolved = [...flags].sort((a, b) => {
    const levelDiff = levelWeight[b.level] - levelWeight[a.level];
    if (levelDiff !== 0) return levelDiff;
    return (b.updatedAt?.getTime() ?? 0) - (a.updatedAt?.getTime() ?? 0);
  })[0];
  return {
    enabled: resolved?.mode === "ENABLED" || resolved?.mode === "EXPERIMENTAL",
    experimental: resolved?.mode === "EXPERIMENTAL",
    providerPrimary: resolved?.providerPrimary ?? "mock",
    providerSecondary: resolved?.providerSecondary ?? null,
    providerForbidden: parseForbiddenProviders(resolved?.providerForbidden)
  };
}

export function parseForbiddenProviders(value: unknown) {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string");
  if (value && typeof value === "object" && "providers" in value) {
    const providers = (value as { providers?: unknown }).providers;
    if (Array.isArray(providers)) return providers.filter((item): item is string => typeof item === "string");
  }
  return [];
}

export function assertProviderAllowed(providerKey: string, forbiddenProviders: string[]) {
  if (forbiddenProviders.includes(providerKey)) {
    throw new Error("Proveedor prohibido por feature flag");
  }
}
