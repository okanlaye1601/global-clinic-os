import { AuditAction, Prisma } from "@prisma/client";
import { prisma } from "@/shared/db/prisma";

type AuditInput = {
  action: AuditAction;
  actorUserId?: string;
  targetUserId?: string;
  organizationId?: string;
  clinicId?: string;
  requestId: string;
  module: string;
  metadata?: Prisma.InputJsonObject;
};

export async function appendAuditEvent(input: AuditInput) {
  return prisma.auditEvent.create({
    data: {
      action: input.action,
      actorUserId: input.actorUserId,
      targetUserId: input.targetUserId,
      organizationId: input.organizationId,
      clinicId: input.clinicId,
      requestId: input.requestId,
      module: input.module,
      metadata: input.metadata ?? {}
    }
  });
}
