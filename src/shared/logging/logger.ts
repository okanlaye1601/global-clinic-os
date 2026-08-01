import { Prisma, TechnicalLogLevel } from "@prisma/client";
import pino from "pino";
import { prisma } from "@/shared/db/prisma";

const logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  redact: {
    paths: ["password", "passwordHash", "token", "sessionToken", "authorization"],
    remove: true
  }
});

type TechnicalLogInput = {
  level: TechnicalLogLevel;
  requestId: string;
  userId?: string;
  organizationId?: string;
  clinicId?: string;
  module: string;
  message: string;
  durationMs?: number;
  result: string;
  metadata?: Prisma.InputJsonObject;
};

export async function writeTechnicalLog(input: TechnicalLogInput) {
  logger[input.level.toLowerCase() as "info" | "warn" | "error"]({
    requestId: input.requestId,
    userId: input.userId,
    organizationId: input.organizationId,
    clinicId: input.clinicId,
    module: input.module,
    durationMs: input.durationMs,
    result: input.result,
    metadata: input.metadata
  }, input.message);

  await prisma.technicalLog.create({
    data: {
      level: input.level,
      requestId: input.requestId,
      userId: input.userId,
      organizationId: input.organizationId,
      clinicId: input.clinicId,
      module: input.module,
      message: input.message,
      durationMs: input.durationMs,
      result: input.result,
      metadata: input.metadata ?? {}
    }
  });
}
