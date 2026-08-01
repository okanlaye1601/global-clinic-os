import { AIProviderStatus } from "@prisma/client";
import { prisma } from "@/shared/db/prisma";
import { AccessDeniedError, NotFoundError } from "@/shared/errors/app-error";
import { MockProviderAdapter, emptyProviderAdapter } from "@/modules/ai/infrastructure/mock-provider-adapter";
import { OpenAIProviderAdapter } from "@/modules/ai/infrastructure/openai-provider-adapter";
import type { AIProviderAdapter } from "@/modules/ai/domain/contracts";

export function adapterForProvider(providerKey: string): AIProviderAdapter {
  if (providerKey === "mock") return new MockProviderAdapter();
  if (providerKey === "openai") return new OpenAIProviderAdapter();
  return emptyProviderAdapter(providerKey);
}

export async function listAIProviders() {
  return prisma.aIProvider.findMany({ orderBy: { displayName: "asc" } });
}

export async function resolveAIProvider(providerKey: string) {
  const provider = await prisma.aIProvider.findUnique({ where: { providerKey } });
  if (!provider) throw new NotFoundError("Proveedor IA no registrado");
  if (!provider.active || provider.status !== AIProviderStatus.ACTIVE) throw new AccessDeniedError("Proveedor IA deshabilitado");
  if (provider.providerKey === "openai" && !process.env.OPENAI_API_KEY) throw new AccessDeniedError("OpenAI registrado pero sin API key local");
  return provider;
}
