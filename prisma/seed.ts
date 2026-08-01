import { PrismaClient, PermissionAction, PermissionScope, RoleCode } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const modules = [
  "identity",
  "tenancy",
  "users",
  "patients",
  "patientPortal",
  "dashboard",
  "scheduling",
  "clinical",
  "odontogram",
  "treatments",
  "budgets",
  "payments",
  "cash",
  "paymentMethods",
  "documents",
  "documentTemplates",
  "consents",
  "audit",
  "files",
  "notifications",
  "integrations",
  "ai"
] as const;

const roleDefinitions: Record<RoleCode, { name: string; description: string }> = {
  SUPER_ADMIN: {
    name: "Super Administrador",
    description: "Configuracion global y administracion multi-sucursal."
  },
  CLINIC_ADMIN: {
    name: "Administrador de clinica",
    description: "Administra usuarios, clinicas y auditoria dentro de su sucursal."
  },
  PROFESSIONAL: {
    name: "Profesional",
    description: "Acceso operativo limitado a su contexto profesional."
  },
  RECEPTION: {
    name: "Recepcion",
    description: "Acceso administrativo operativo sin datos clinicos sensibles."
  },
  CRM: {
    name: "CRM/Comercial",
    description: "Acceso comercial restringido."
  },
  AUDITOR: {
    name: "Auditor de solo lectura",
    description: "Consulta autorizada sin escritura."
  }
};

async function upsertRole(code: RoleCode) {
  return prisma.role.upsert({
    where: { code },
    update: roleDefinitions[code],
    create: { code, ...roleDefinitions[code] }
  });
}

async function grant(roleId: string, module: string, action: PermissionAction, scope: PermissionScope) {
  const permission = await prisma.permission.upsert({
    where: { module_action_scope: { module, action, scope } },
    update: {},
    create: {
      module,
      action,
      scope,
      description: `${module}:${action}:${scope}`
    }
  });

  await prisma.rolePermission.upsert({
    where: { roleId_permissionId: { roleId, permissionId: permission.id } },
    update: {},
    create: { roleId, permissionId: permission.id }
  });
}

async function createUser(email: string, name: string) {
  return prisma.user.upsert({
    where: { email },
    update: { name },
    create: {
      email,
      name,
      passwordHash: await bcrypt.hash("Demo12345!", 12)
    }
  });
}

async function main() {
  const organization = await prisma.organization.upsert({
    where: { slug: "global-demo" },
    update: { name: "Global Clinic Demo" },
    create: { name: "Global Clinic Demo", slug: "global-demo" }
  });

  const clinic = await prisma.clinic.upsert({
    where: { organizationId_slug: { organizationId: organization.id, slug: "sucursal-central" } },
    update: { name: "Sucursal Central" },
    create: {
      organizationId: organization.id,
      name: "Sucursal Central",
      slug: "sucursal-central"
    }
  });

  const secondaryClinic = await prisma.clinic.upsert({
    where: { organizationId_slug: { organizationId: organization.id, slug: "sucursal-norte" } },
    update: { name: "Sucursal Norte" },
    create: {
      organizationId: organization.id,
      name: "Sucursal Norte",
      slug: "sucursal-norte"
    }
  });

  const roles = Object.fromEntries(
    await Promise.all(Object.values(RoleCode).map(async (code) => [code, await upsertRole(code)]))
  ) as Record<RoleCode, Awaited<ReturnType<typeof upsertRole>>>;

  for (const moduleName of modules) {
    await grant(roles.SUPER_ADMIN.id, moduleName, "MANAGE", "ORGANIZATION");
    await grant(roles.CLINIC_ADMIN.id, moduleName, "MANAGE", "CLINIC");
    await grant(roles.AUDITOR.id, moduleName, "READ", "CLINIC");
  }

  await grant(roles.PROFESSIONAL.id, "patients", "READ", "CLINIC");
  await grant(roles.PROFESSIONAL.id, "patients", "UPDATE", "CLINIC");
  await grant(roles.RECEPTION.id, "patients", "MANAGE", "CLINIC");
  await grant(roles.CRM.id, "patients", "READ", "CLINIC");
  await grant(roles.CRM.id, "patients", "UPDATE", "CLINIC");
  await grant(roles.CLINIC_ADMIN.id, "patientPortal", "MANAGE", "CLINIC");
  await grant(roles.SUPER_ADMIN.id, "patientPortal", "MANAGE", "ORGANIZATION");
  await grant(roles.CLINIC_ADMIN.id, "scheduling", "MANAGE", "CLINIC");
  await grant(roles.SUPER_ADMIN.id, "scheduling", "MANAGE", "ORGANIZATION");
  await grant(roles.RECEPTION.id, "scheduling", "MANAGE", "CLINIC");
  await grant(roles.PROFESSIONAL.id, "scheduling", "READ", "OWN");
  await grant(roles.PROFESSIONAL.id, "scheduling", "UPDATE", "OWN");
  await grant(roles.PROFESSIONAL.id, "clinical", "CREATE", "CLINIC");
  await grant(roles.PROFESSIONAL.id, "clinical", "READ", "CLINIC");
  await grant(roles.PROFESSIONAL.id, "clinical", "UPDATE", "CLINIC");
  await grant(roles.RECEPTION.id, "clinical", "READ", "CLINIC");
  await grant(roles.PROFESSIONAL.id, "odontogram", "CREATE", "CLINIC");
  await grant(roles.PROFESSIONAL.id, "odontogram", "READ", "CLINIC");
  await grant(roles.PROFESSIONAL.id, "odontogram", "UPDATE", "CLINIC");
  await grant(roles.PROFESSIONAL.id, "odontogram", "DELETE", "CLINIC");
  await grant(roles.RECEPTION.id, "odontogram", "READ", "CLINIC");
  await grant(roles.PROFESSIONAL.id, "treatments", "CREATE", "CLINIC");
  await grant(roles.PROFESSIONAL.id, "treatments", "READ", "CLINIC");
  await grant(roles.PROFESSIONAL.id, "treatments", "UPDATE", "CLINIC");
  await grant(roles.PROFESSIONAL.id, "treatments", "DELETE", "CLINIC");
  await grant(roles.RECEPTION.id, "treatments", "READ", "CLINIC");
  await grant(roles.PROFESSIONAL.id, "budgets", "CREATE", "CLINIC");
  await grant(roles.PROFESSIONAL.id, "budgets", "READ", "CLINIC");
  await grant(roles.PROFESSIONAL.id, "budgets", "UPDATE", "CLINIC");
  await grant(roles.RECEPTION.id, "budgets", "READ", "CLINIC");
  await grant(roles.RECEPTION.id, "budgets", "UPDATE", "CLINIC");
  await grant(roles.PROFESSIONAL.id, "payments", "READ", "CLINIC");
  await grant(roles.RECEPTION.id, "payments", "CREATE", "CLINIC");
  await grant(roles.RECEPTION.id, "payments", "READ", "CLINIC");
  await grant(roles.RECEPTION.id, "cash", "CREATE", "CLINIC");
  await grant(roles.RECEPTION.id, "cash", "READ", "CLINIC");
  await grant(roles.RECEPTION.id, "cash", "UPDATE", "CLINIC");
  await grant(roles.RECEPTION.id, "paymentMethods", "READ", "CLINIC");
  await grant(roles.CLINIC_ADMIN.id, "paymentMethods", "MANAGE", "CLINIC");
  await grant(roles.PROFESSIONAL.id, "documents", "CREATE", "CLINIC");
  await grant(roles.PROFESSIONAL.id, "documents", "READ", "CLINIC");
  await grant(roles.PROFESSIONAL.id, "documents", "UPDATE", "CLINIC");
  await grant(roles.PROFESSIONAL.id, "consents", "CREATE", "CLINIC");
  await grant(roles.PROFESSIONAL.id, "consents", "READ", "CLINIC");
  await grant(roles.PROFESSIONAL.id, "consents", "UPDATE", "CLINIC");
  await grant(roles.RECEPTION.id, "documents", "CREATE", "CLINIC");
  await grant(roles.RECEPTION.id, "documents", "READ", "CLINIC");
  await grant(roles.RECEPTION.id, "documents", "UPDATE", "CLINIC");
  await grant(roles.RECEPTION.id, "documentTemplates", "READ", "CLINIC");
  await grant(roles.PROFESSIONAL.id, "documentTemplates", "READ", "CLINIC");

  await grant(roles.PROFESSIONAL.id, "identity", "READ", "OWN");
  await grant(roles.PROFESSIONAL.id, "tenancy", "READ", "CLINIC");
  await grant(roles.RECEPTION.id, "identity", "READ", "OWN");
  await grant(roles.RECEPTION.id, "tenancy", "READ", "CLINIC");
  await grant(roles.CRM.id, "identity", "READ", "OWN");
  await grant(roles.CRM.id, "tenancy", "READ", "CLINIC");

  const users = [
    { email: "superadmin@globalclinic.test", name: "Super Admin Demo", role: "SUPER_ADMIN" as const },
    { email: "admin@globalclinic.test", name: "Admin Demo", role: "CLINIC_ADMIN" as const },
    { email: "profesional@globalclinic.test", name: "Profesional Demo", role: "PROFESSIONAL" as const },
    { email: "recepcion@globalclinic.test", name: "Recepcion Demo", role: "RECEPTION" as const }
  ];

  for (const demoUser of users) {
    const user = await createUser(demoUser.email, demoUser.name);
    await prisma.membership.upsert({
      where: { userId_clinicId: { userId: user.id, clinicId: clinic.id } },
      update: { roleId: roles[demoUser.role].id, organizationId: organization.id },
      create: {
        userId: user.id,
        organizationId: organization.id,
        clinicId: clinic.id,
        roleId: roles[demoUser.role].id
      }
    });
  }

  const admin = await prisma.user.findUniqueOrThrow({ where: { email: "admin@globalclinic.test" } });
  await prisma.membership.upsert({
    where: { userId_clinicId: { userId: admin.id, clinicId: secondaryClinic.id } },
    update: { roleId: roles.CLINIC_ADMIN.id, organizationId: organization.id },
    create: {
      userId: admin.id,
      organizationId: organization.id,
      clinicId: secondaryClinic.id,
      roleId: roles.CLINIC_ADMIN.id
    }
  });

  await prisma.auditEvent.create({
    data: {
      action: "USER_CREATED",
      requestId: "seed",
      module: "identity",
      organizationId: organization.id,
      clinicId: clinic.id,
      metadata: { seed: true, users: users.map((user) => user.email) }
    }
  });

  const demoPatient = await prisma.patient.upsert({
    where: {
      clinicId_documentType_documentNumber: {
        clinicId: clinic.id,
        documentType: "DNI",
        documentNumber: "10000001"
      }
    },
    update: {
      firstName: "Paciente",
      lastName: "Demo",
      phone: "+5491100000001",
      email: "paciente.demo@example.test",
      status: "ACTIVE"
    },
    create: {
      organizationId: organization.id,
      clinicId: clinic.id,
      firstName: "Paciente",
      lastName: "Demo",
      documentType: "DNI",
      documentNumber: "10000001",
      phone: "+5491100000001",
      email: "paciente.demo@example.test"
    }
  });

  await prisma.patientPortalAccount.upsert({
    where: { patientId: demoPatient.id },
    update: {
      email: "paciente@globalclinic.test",
      passwordHash: await bcrypt.hash("Paciente12345!", 12),
      status: "ACTIVE",
      organizationId: organization.id,
      clinicId: clinic.id
    },
    create: {
      organizationId: organization.id,
      clinicId: clinic.id,
      patientId: demoPatient.id,
      email: "paciente@globalclinic.test",
      passwordHash: await bcrypt.hash("Paciente12345!", 12)
    }
  });

  const clinicalRecord = await prisma.clinicalRecord.upsert({
    where: { patientId: demoPatient.id },
    update: {
      organizationId: organization.id,
      clinicId: clinic.id,
      summary: "Ficha clinica demo sin datos sensibles.",
      consultationReason: "Registro inicial administrativo.",
      medicalHistory: "Sin antecedentes cargados.",
      allergies: "Sin alergias registradas.",
      currentMedication: "Sin medicacion registrada.",
      systemicDiseases: "Sin enfermedades sistemicas registradas.",
      relevantHabits: "Sin habitos registrados.",
      generalObservations: "Informacion de demostracion."
    },
    create: {
      organizationId: organization.id,
      clinicId: clinic.id,
      patientId: demoPatient.id,
      summary: "Ficha clinica demo sin datos sensibles.",
      consultationReason: "Registro inicial administrativo.",
      medicalHistory: "Sin antecedentes cargados.",
      allergies: "Sin alergias registradas.",
      currentMedication: "Sin medicacion registrada.",
      systemicDiseases: "Sin enfermedades sistemicas registradas.",
      relevantHabits: "Sin habitos registrados.",
      generalObservations: "Informacion de demostracion."
    }
  });

  await prisma.clinicalRecordVersion.upsert({
    where: { clinicalRecordId_versionNumber: { clinicalRecordId: clinicalRecord.id, versionNumber: 1 } },
    update: {},
    create: {
      clinicalRecordId: clinicalRecord.id,
      organizationId: organization.id,
      clinicId: clinic.id,
      patientId: demoPatient.id,
      versionNumber: 1,
      changedByUserId: admin.id,
      changeReason: "Seed demo",
      snapshot: {
        summary: clinicalRecord.summary,
        consultationReason: clinicalRecord.consultationReason,
        medicalHistory: clinicalRecord.medicalHistory,
        allergies: clinicalRecord.allergies,
        currentMedication: clinicalRecord.currentMedication,
        systemicDiseases: clinicalRecord.systemicDiseases,
        relevantHabits: clinicalRecord.relevantHabits,
        generalObservations: clinicalRecord.generalObservations
      }
    }
  });

  const professional = await prisma.user.findUniqueOrThrow({ where: { email: "profesional@globalclinic.test" } });

  const demoOdontogramEntry = await prisma.odontogramEntry.upsert({
    where: { id: "seed-odontogram-entry-001" },
    update: {
      organizationId: organization.id,
      clinicId: clinic.id,
      patientId: demoPatient.id,
      toothNumber: 16,
      surface: "OCCLUSAL_INCISAL",
      status: "OBSERVATION",
      category: "EXISTING",
      note: "Hallazgo demo sin datos clinicos sensibles",
      professionalId: professional.id,
      voidedAt: null
    },
    create: {
      id: "seed-odontogram-entry-001",
      organizationId: organization.id,
      clinicId: clinic.id,
      patientId: demoPatient.id,
      toothNumber: 16,
      surface: "OCCLUSAL_INCISAL",
      status: "OBSERVATION",
      category: "EXISTING",
      note: "Hallazgo demo sin datos clinicos sensibles",
      professionalId: professional.id
    }
  });

  await prisma.odontogramEntryHistory.upsert({
    where: { id: "seed-odontogram-history-001" },
    update: {},
    create: {
      id: "seed-odontogram-history-001",
      odontogramEntryId: demoOdontogramEntry.id,
      organizationId: organization.id,
      clinicId: clinic.id,
      patientId: demoPatient.id,
      changedByUserId: professional.id,
      action: "CREATED",
      snapshot: {
        toothNumber: demoOdontogramEntry.toothNumber,
        surface: demoOdontogramEntry.surface,
        status: demoOdontogramEntry.status,
        category: demoOdontogramEntry.category,
        note: demoOdontogramEntry.note
      }
    }
  });

  const demoTreatmentPlan = await prisma.treatmentPlan.upsert({
    where: { id: "seed-treatment-plan-001" },
    update: {
      organizationId: organization.id,
      clinicId: clinic.id,
      patientId: demoPatient.id,
      name: "Plan demo de control odontologico",
      description: "Plan de demostracion sin datos clinicos sensibles.",
      diagnosis: "Diagnostico demo",
      professionalId: professional.id,
      status: "IN_PROGRESS",
      notes: "Plan activo para validar el ciclo clinico.",
      startedAt: new Date(),
      createdById: admin.id,
      updatedById: admin.id
    },
    create: {
      id: "seed-treatment-plan-001",
      organizationId: organization.id,
      clinicId: clinic.id,
      patientId: demoPatient.id,
      name: "Plan demo de control odontologico",
      description: "Plan de demostracion sin datos clinicos sensibles.",
      diagnosis: "Diagnostico demo",
      professionalId: professional.id,
      status: "IN_PROGRESS",
      notes: "Plan activo para validar el ciclo clinico.",
      startedAt: new Date(),
      createdById: admin.id
    }
  });

  const demoTreatmentProcedure = await prisma.treatmentProcedure.upsert({
    where: { id: "seed-treatment-procedure-001" },
    update: {
      organizationId: organization.id,
      clinicId: clinic.id,
      treatmentPlanId: demoTreatmentPlan.id,
      name: "Procedimiento demo",
      description: "Procedimiento de demostracion.",
      toothNumber: 16,
      surface: "OCCLUSAL_INCISAL",
      quantity: "1",
      unitPrice: "25000",
      discountType: "NONE",
      discountValue: "0",
      total: "25000",
      professionalId: professional.id,
      status: "PENDING",
      odontogramFindingId: demoOdontogramEntry.id,
      createdById: admin.id,
      updatedById: admin.id
    },
    create: {
      id: "seed-treatment-procedure-001",
      organizationId: organization.id,
      clinicId: clinic.id,
      treatmentPlanId: demoTreatmentPlan.id,
      name: "Procedimiento demo",
      description: "Procedimiento de demostracion.",
      toothNumber: 16,
      surface: "OCCLUSAL_INCISAL",
      quantity: "1",
      unitPrice: "25000",
      discountType: "NONE",
      discountValue: "0",
      total: "25000",
      professionalId: professional.id,
      status: "PENDING",
      odontogramFindingId: demoOdontogramEntry.id,
      createdById: admin.id
    }
  });

  const budgetExpiresAt = new Date();
  budgetExpiresAt.setDate(budgetExpiresAt.getDate() + 15);
  const expiredBudgetDate = new Date();
  expiredBudgetDate.setDate(expiredBudgetDate.getDate() - 1);

  const budgetSeeds = [
    { id: "seed-budget-draft-001", number: "PRES-0001", status: "DRAFT" as const, expiresAt: budgetExpiresAt },
    { id: "seed-budget-sent-001", number: "PRES-0002", status: "SENT" as const, expiresAt: budgetExpiresAt, sentAt: new Date() },
    { id: "seed-budget-accepted-001", number: "PRES-0003", status: "ACCEPTED" as const, expiresAt: budgetExpiresAt, acceptedAt: new Date(), itemStatus: "ACCEPTED" as const },
    { id: "seed-budget-partial-001", number: "PRES-0004", status: "PARTIALLY_ACCEPTED" as const, expiresAt: budgetExpiresAt, acceptedAt: new Date(), itemStatus: "ACCEPTED" as const },
    { id: "seed-budget-expired-001", number: "PRES-0005", status: "EXPIRED" as const, expiresAt: expiredBudgetDate }
  ];

  for (const item of budgetSeeds) {
    const budget = await prisma.budget.upsert({
      where: { id: item.id },
      update: {
        organizationId: organization.id,
        clinicId: clinic.id,
        patientId: demoPatient.id,
        treatmentPlanId: demoTreatmentPlan.id,
        budgetNumber: item.number,
        version: 1,
        title: `Presupuesto demo ${item.number}`,
        notes: "Condiciones demo sin datos financieros reales.",
        subtotal: "25000",
        discount: "0",
        tax: "0",
        total: "25000",
        currency: "ARS",
        status: item.status,
        expiresAt: item.expiresAt,
        sentAt: item.sentAt ?? null,
        acceptedAt: item.acceptedAt ?? null,
        rejectedAt: null,
        createdById: admin.id,
        updatedById: admin.id
      },
      create: {
        id: item.id,
        organizationId: organization.id,
        clinicId: clinic.id,
        patientId: demoPatient.id,
        treatmentPlanId: demoTreatmentPlan.id,
        budgetNumber: item.number,
        version: 1,
        title: `Presupuesto demo ${item.number}`,
        notes: "Condiciones demo sin datos financieros reales.",
        subtotal: "25000",
        discount: "0",
        tax: "0",
        total: "25000",
        currency: "ARS",
        status: item.status,
        expiresAt: item.expiresAt,
        sentAt: item.sentAt ?? null,
        acceptedAt: item.acceptedAt ?? null,
        createdById: admin.id
      }
    });

    await prisma.budgetItem.upsert({
      where: { budgetId_treatmentProcedureId: { budgetId: budget.id, treatmentProcedureId: demoTreatmentProcedure.id } },
      update: {
        description: demoTreatmentProcedure.description ?? demoTreatmentProcedure.name,
        quantity: demoTreatmentProcedure.quantity,
        unitPrice: demoTreatmentProcedure.unitPrice,
        discount: "0",
        total: demoTreatmentProcedure.total,
        status: item.itemStatus ?? "INCLUDED"
      },
      create: {
        budgetId: budget.id,
        treatmentProcedureId: demoTreatmentProcedure.id,
        description: demoTreatmentProcedure.description ?? demoTreatmentProcedure.name,
        quantity: demoTreatmentProcedure.quantity,
        unitPrice: demoTreatmentProcedure.unitPrice,
        discount: "0",
        total: demoTreatmentProcedure.total,
        status: item.itemStatus ?? "INCLUDED"
      }
    });
  }

  const cashMethod = await prisma.paymentMethod.upsert({
    where: { id: "seed-payment-method-cash" },
    update: { organizationId: organization.id, clinicId: clinic.id, name: "Efectivo", type: "CASH", active: true, requiresReference: false },
    create: { id: "seed-payment-method-cash", organizationId: organization.id, clinicId: clinic.id, name: "Efectivo", type: "CASH", active: true, requiresReference: false }
  });
  const cardMethod = await prisma.paymentMethod.upsert({
    where: { id: "seed-payment-method-card" },
    update: { organizationId: organization.id, clinicId: clinic.id, name: "Tarjeta", type: "CARD", active: true, requiresReference: true },
    create: { id: "seed-payment-method-card", organizationId: organization.id, clinicId: clinic.id, name: "Tarjeta", type: "CARD", active: true, requiresReference: true }
  });
  await prisma.paymentMethod.upsert({
    where: { id: "seed-payment-method-transfer" },
    update: { organizationId: organization.id, clinicId: clinic.id, name: "Transferencia", type: "BANK_TRANSFER", active: true, requiresReference: true },
    create: { id: "seed-payment-method-transfer", organizationId: organization.id, clinicId: clinic.id, name: "Transferencia", type: "BANK_TRANSFER", active: true, requiresReference: true }
  });
  await prisma.paymentMethod.upsert({
    where: { id: "seed-payment-method-other" },
    update: { organizationId: organization.id, clinicId: clinic.id, name: "Otro", type: "OTHER", active: true, requiresReference: false },
    create: { id: "seed-payment-method-other", organizationId: organization.id, clinicId: clinic.id, name: "Otro", type: "OTHER", active: true, requiresReference: false }
  });

  const cashSession = await prisma.cashSession.upsert({
    where: { id: "seed-cash-session-open-001" },
    update: {
      organizationId: organization.id,
      clinicId: clinic.id,
      openedById: admin.id,
      openingAmount: "50000",
      status: "OPEN",
      closedById: null,
      closedAt: null,
      closingAmount: null,
      expectedAmount: null,
      difference: null,
      notes: "Caja demo abierta."
    },
    create: {
      id: "seed-cash-session-open-001",
      organizationId: organization.id,
      clinicId: clinic.id,
      openedById: admin.id,
      openingAmount: "50000",
      notes: "Caja demo abierta."
    }
  });

  await prisma.cashMovement.upsert({
    where: { id: "seed-cash-movement-001" },
    update: { organizationId: organization.id, clinicId: clinic.id, cashSessionId: cashSession.id, type: "INCOME", amount: "5000", description: "Ingreso manual demo", createdById: admin.id },
    create: { id: "seed-cash-movement-001", organizationId: organization.id, clinicId: clinic.id, cashSessionId: cashSession.id, type: "INCOME", amount: "5000", description: "Ingreso manual demo", createdById: admin.id }
  });

  const fullPayment = await prisma.payment.upsert({
    where: { id: "seed-payment-full-001" },
    update: {
      organizationId: organization.id,
      clinicId: clinic.id,
      patientId: demoPatient.id,
      budgetId: "seed-budget-accepted-001",
      treatmentPlanId: demoTreatmentPlan.id,
      cashSessionId: cashSession.id,
      amount: "25000",
      currency: "ARS",
      paymentMethodId: cashMethod.id,
      receiptNumber: "REC-2026-000001",
      reference: null,
      notes: "Pago total demo.",
      status: "COMPLETED",
      paidAt: new Date(),
      createdById: admin.id,
      cancelledAt: null,
      cancelledById: null,
      cancellationReason: null
    },
    create: {
      id: "seed-payment-full-001",
      organizationId: organization.id,
      clinicId: clinic.id,
      patientId: demoPatient.id,
      budgetId: "seed-budget-accepted-001",
      treatmentPlanId: demoTreatmentPlan.id,
      cashSessionId: cashSession.id,
      amount: "25000",
      currency: "ARS",
      paymentMethodId: cashMethod.id,
      receiptNumber: "REC-2026-000001",
      notes: "Pago total demo.",
      paidAt: new Date(),
      createdById: admin.id
    }
  });

  const partialPayment = await prisma.payment.upsert({
    where: { id: "seed-payment-partial-001" },
    update: {
      organizationId: organization.id,
      clinicId: clinic.id,
      patientId: demoPatient.id,
      budgetId: "seed-budget-partial-001",
      treatmentPlanId: demoTreatmentPlan.id,
      amount: "10000",
      currency: "ARS",
      paymentMethodId: cardMethod.id,
      receiptNumber: "REC-2026-000002",
      reference: "DEMO-REF-001",
      notes: "Pago parcial demo.",
      status: "COMPLETED",
      paidAt: new Date(),
      createdById: admin.id,
      cancelledAt: null,
      cancelledById: null,
      cancellationReason: null
    },
    create: {
      id: "seed-payment-partial-001",
      organizationId: organization.id,
      clinicId: clinic.id,
      patientId: demoPatient.id,
      budgetId: "seed-budget-partial-001",
      treatmentPlanId: demoTreatmentPlan.id,
      amount: "10000",
      currency: "ARS",
      paymentMethodId: cardMethod.id,
      receiptNumber: "REC-2026-000002",
      reference: "DEMO-REF-001",
      notes: "Pago parcial demo.",
      paidAt: new Date(),
      createdById: admin.id
    }
  });

  await prisma.paymentAllocation.upsert({
    where: { id: "seed-payment-allocation-full-001" },
    update: { organizationId: organization.id, clinicId: clinic.id, paymentId: fullPayment.id, budgetId: "seed-budget-accepted-001", treatmentPlanId: demoTreatmentPlan.id, treatmentProcedureId: demoTreatmentProcedure.id, amount: "25000" },
    create: { id: "seed-payment-allocation-full-001", organizationId: organization.id, clinicId: clinic.id, paymentId: fullPayment.id, budgetId: "seed-budget-accepted-001", treatmentPlanId: demoTreatmentPlan.id, treatmentProcedureId: demoTreatmentProcedure.id, amount: "25000" }
  });

  await prisma.paymentAllocation.upsert({
    where: { id: "seed-payment-allocation-partial-001" },
    update: { organizationId: organization.id, clinicId: clinic.id, paymentId: partialPayment.id, budgetId: "seed-budget-partial-001", treatmentPlanId: demoTreatmentPlan.id, treatmentProcedureId: demoTreatmentProcedure.id, amount: "10000" },
    create: { id: "seed-payment-allocation-partial-001", organizationId: organization.id, clinicId: clinic.id, paymentId: partialPayment.id, budgetId: "seed-budget-partial-001", treatmentPlanId: demoTreatmentPlan.id, treatmentProcedureId: demoTreatmentProcedure.id, amount: "10000" }
  });

  const templateSeeds = [
    ["seed-template-consent-general", "Consentimiento general de atencion odontologica", "INFORMED_CONSENT", "Yo, {{patient.fullName}}, DNI {{patient.documentNumber}}, declaro haber recibido informacion general sobre la atencion odontologica en {{clinic.name}} el {{currentDate}}. Texto demo editable por la clinica."],
    ["seed-template-consent-extraction", "Consentimiento para extraccion dental", "INFORMED_CONSENT", "Yo, {{patient.fullName}}, declaro haber recibido informacion sobre una extraccion dental asociada a {{treatmentPlan.name}}. Entiendo indicaciones, alternativas y cuidados. Texto demo editable."],
    ["seed-template-consent-implants", "Consentimiento para implantes", "INFORMED_CONSENT", "Yo, {{patient.fullName}}, declaro haber recibido informacion sobre tratamiento con implantes. Este texto demo debe ser revisado por la clinica."],
    ["seed-template-consent-ortho", "Consentimiento para ortodoncia", "INFORMED_CONSENT", "Yo, {{patient.fullName}}, declaro conocer los controles y cuidados generales de ortodoncia. Texto demo editable."],
    ["seed-template-certificate", "Certificado de asistencia", "CERTIFICATE", "Se certifica que {{patient.fullName}} asistio a {{clinic.name}} en fecha {{currentDate}}. Emitido por {{professional.fullName}}."],
    ["seed-template-postop", "Indicacion postoperatoria", "PRESCRIPTION", "Indicaciones generales postoperatorias para {{patient.fullName}}: mantener higiene, seguir controles y consultar ante molestias. Texto demo editable."],
    ["seed-template-prescription", "Receta o indicacion clinica generica", "PRESCRIPTION", "Indicacion clinica generica para {{patient.fullName}} emitida el {{currentDate}} por {{professional.fullName}}. Texto demo editable."]
  ] as const;

  const templates = [];
  for (const [id, name, category, content] of templateSeeds) {
    templates.push(await prisma.documentTemplate.upsert({
      where: { id },
      update: { organizationId: organization.id, clinicId: clinic.id, name, category, content, variables: ["patient.fullName", "patient.documentNumber", "clinic.name", "currentDate"], active: true, createdById: admin.id },
      create: { id, organizationId: organization.id, clinicId: clinic.id, name, category, content, variables: ["patient.fullName", "patient.documentNumber", "clinic.name", "currentDate"], active: true, createdById: admin.id }
    }));
  }

  const visibleDocument = await prisma.clinicalDocument.upsert({
    where: { id: "seed-document-visible-001" },
    update: { organizationId: organization.id, clinicId: clinic.id, patientId: demoPatient.id, category: "CERTIFICATE", title: "Certificado demo visible", description: "Documento generado de demostracion.", status: "ACTIVE", visibility: "PATIENT_VISIBLE", sourceType: "GENERATED", createdById: admin.id },
    create: { id: "seed-document-visible-001", organizationId: organization.id, clinicId: clinic.id, patientId: demoPatient.id, category: "CERTIFICATE", title: "Certificado demo visible", description: "Documento generado de demostracion.", status: "ACTIVE", visibility: "PATIENT_VISIBLE", sourceType: "GENERATED", createdById: admin.id }
  });
  await prisma.documentVersion.upsert({
    where: { clinicalDocumentId_versionNumber: { clinicalDocumentId: visibleDocument.id, versionNumber: 1 } },
    update: { content: "Certificado demo visible para el portal del paciente.", createdById: admin.id },
    create: { organizationId: organization.id, clinicalDocumentId: visibleDocument.id, versionNumber: 1, content: "Certificado demo visible para el portal del paciente.", generatedData: { seed: true }, createdById: admin.id }
  });
  const visibleVersion2 = await prisma.documentVersion.upsert({
    where: { clinicalDocumentId_versionNumber: { clinicalDocumentId: visibleDocument.id, versionNumber: 2 } },
    update: { content: "Certificado demo visible actualizado con segunda version.", createdById: admin.id },
    create: { organizationId: organization.id, clinicalDocumentId: visibleDocument.id, versionNumber: 2, content: "Certificado demo visible actualizado con segunda version.", generatedData: { seed: true }, createdById: admin.id }
  });
  await prisma.clinicalDocument.update({ where: { id: visibleDocument.id }, data: { currentVersionId: visibleVersion2.id } });

  const internalDocument = await prisma.clinicalDocument.upsert({
    where: { id: "seed-document-internal-001" },
    update: { organizationId: organization.id, clinicId: clinic.id, patientId: demoPatient.id, category: "EXAM_RESULT", title: "Estudio interno demo", description: "Referencia interna sin archivo real.", status: "ACTIVE", visibility: "INTERNAL", sourceType: "GENERATED", createdById: admin.id },
    create: { id: "seed-document-internal-001", organizationId: organization.id, clinicId: clinic.id, patientId: demoPatient.id, category: "EXAM_RESULT", title: "Estudio interno demo", description: "Referencia interna sin archivo real.", status: "ACTIVE", visibility: "INTERNAL", sourceType: "GENERATED", createdById: admin.id }
  });
  const internalVersion = await prisma.documentVersion.upsert({
    where: { clinicalDocumentId_versionNumber: { clinicalDocumentId: internalDocument.id, versionNumber: 1 } },
    update: { content: "Documento interno demo no visible en portal.", createdById: admin.id },
    create: { organizationId: organization.id, clinicalDocumentId: internalDocument.id, versionNumber: 1, content: "Documento interno demo no visible en portal.", generatedData: { seed: true }, createdById: admin.id }
  });
  await prisma.clinicalDocument.update({ where: { id: internalDocument.id }, data: { currentVersionId: internalVersion.id } });

  const consentDocument = await prisma.clinicalDocument.upsert({
    where: { id: "seed-consent-document-accepted-001" },
    update: { organizationId: organization.id, clinicId: clinic.id, patientId: demoPatient.id, category: "INFORMED_CONSENT", title: "Consentimiento general aceptado demo", status: "ACTIVE", visibility: "PATIENT_VISIBLE", sourceType: "GENERATED", relatedTreatmentPlanId: demoTreatmentPlan.id, createdById: admin.id },
    create: { id: "seed-consent-document-accepted-001", organizationId: organization.id, clinicId: clinic.id, patientId: demoPatient.id, category: "INFORMED_CONSENT", title: "Consentimiento general aceptado demo", status: "ACTIVE", visibility: "PATIENT_VISIBLE", sourceType: "GENERATED", relatedTreatmentPlanId: demoTreatmentPlan.id, createdById: admin.id }
  });
  const consentVersion = await prisma.documentVersion.upsert({
    where: { clinicalDocumentId_versionNumber: { clinicalDocumentId: consentDocument.id, versionNumber: 1 } },
    update: { content: "Consentimiento general aceptado demo. Texto editable en plantillas.", createdById: admin.id },
    create: { organizationId: organization.id, clinicalDocumentId: consentDocument.id, versionNumber: 1, content: "Consentimiento general aceptado demo. Texto editable en plantillas.", generatedData: { seed: true }, createdById: admin.id }
  });
  await prisma.clinicalDocument.update({ where: { id: consentDocument.id }, data: { currentVersionId: consentVersion.id } });
  await prisma.informedConsent.upsert({
    where: { clinicalDocumentId: consentDocument.id },
    update: { organizationId: organization.id, clinicId: clinic.id, patientId: demoPatient.id, templateId: "seed-template-consent-general", treatmentPlanId: demoTreatmentPlan.id, status: "ACCEPTED", acceptedAt: new Date(), acceptedVersionId: consentVersion.id, acceptedByPatientName: "Paciente Demo", patientDocumentNumber: demoPatient.documentNumber, professionalId: professional.id, createdById: admin.id },
    create: { organizationId: organization.id, clinicId: clinic.id, patientId: demoPatient.id, clinicalDocumentId: consentDocument.id, templateId: "seed-template-consent-general", treatmentPlanId: demoTreatmentPlan.id, status: "ACCEPTED", acceptedAt: new Date(), acceptedVersionId: consentVersion.id, acceptedByPatientName: "Paciente Demo", patientDocumentNumber: demoPatient.documentNumber, professionalId: professional.id, createdById: admin.id }
  });

  const pendingConsentDocument = await prisma.clinicalDocument.upsert({
    where: { id: "seed-consent-document-pending-001" },
    update: { organizationId: organization.id, clinicId: clinic.id, patientId: demoPatient.id, category: "INFORMED_CONSENT", title: "Consentimiento extraccion pendiente demo", status: "ACTIVE", visibility: "PATIENT_VISIBLE", sourceType: "GENERATED", relatedTreatmentPlanId: demoTreatmentPlan.id, createdById: admin.id },
    create: { id: "seed-consent-document-pending-001", organizationId: organization.id, clinicId: clinic.id, patientId: demoPatient.id, category: "INFORMED_CONSENT", title: "Consentimiento extraccion pendiente demo", status: "ACTIVE", visibility: "PATIENT_VISIBLE", sourceType: "GENERATED", relatedTreatmentPlanId: demoTreatmentPlan.id, createdById: admin.id }
  });
  const pendingConsentVersion = await prisma.documentVersion.upsert({
    where: { clinicalDocumentId_versionNumber: { clinicalDocumentId: pendingConsentDocument.id, versionNumber: 1 } },
    update: { content: "Consentimiento pendiente demo para extraccion. Texto editable.", createdById: admin.id },
    create: { organizationId: organization.id, clinicalDocumentId: pendingConsentDocument.id, versionNumber: 1, content: "Consentimiento pendiente demo para extraccion. Texto editable.", generatedData: { seed: true }, createdById: admin.id }
  });
  await prisma.clinicalDocument.update({ where: { id: pendingConsentDocument.id }, data: { currentVersionId: pendingConsentVersion.id } });
  await prisma.informedConsent.upsert({
    where: { clinicalDocumentId: pendingConsentDocument.id },
    update: { organizationId: organization.id, clinicId: clinic.id, patientId: demoPatient.id, templateId: "seed-template-consent-extraction", treatmentPlanId: demoTreatmentPlan.id, treatmentProcedureId: demoTreatmentProcedure.id, status: "PENDING", acceptedAt: null, acceptedVersionId: null, professionalId: professional.id, createdById: admin.id },
    create: { organizationId: organization.id, clinicId: clinic.id, patientId: demoPatient.id, clinicalDocumentId: pendingConsentDocument.id, templateId: "seed-template-consent-extraction", treatmentPlanId: demoTreatmentPlan.id, treatmentProcedureId: demoTreatmentProcedure.id, status: "PENDING", professionalId: professional.id, createdById: admin.id }
  });

  const aiProviders = [
    ["seed-ai-provider-mock", "mock", "Mock Provider", "ACTIVE", true, false, "mock://local"],
    ["seed-ai-provider-openai", "openai", "OpenAI", "DISABLED", false, false, "env:OPENAI_API_KEY"],
    ["seed-ai-provider-anthropic", "anthropic", "Anthropic Claude", "DISABLED", false, false, "env:ANTHROPIC_API_KEY"],
    ["seed-ai-provider-gemini", "gemini", "Google Gemini", "DISABLED", false, false, "env:GEMINI_API_KEY"],
    ["seed-ai-provider-xai", "xai", "xAI Grok", "DISABLED", false, true, "env:XAI_API_KEY"],
    ["seed-ai-provider-mistral", "mistral", "Mistral", "DISABLED", false, true, "env:MISTRAL_API_KEY"],
    ["seed-ai-provider-llama", "llama", "Meta Llama", "DISABLED", false, true, "secret:llama-provider"],
    ["seed-ai-provider-deepseek", "deepseek", "DeepSeek", "DISABLED", false, true, "env:DEEPSEEK_API_KEY"]
  ] as const;
  for (const [id, providerKey, displayName, status, active, experimental, configurationReference] of aiProviders) {
    await prisma.aIProvider.upsert({
      where: { providerKey },
      update: { displayName, status, active, experimental, configurationReference, capabilities: ["CLINICAL_SUMMARY", "EVOLUTION_DRAFT", "TREATMENT_EXPLANATION", "DAILY_OPERATIONAL_SUMMARY", "DOCUMENT_DRAFT"] },
      create: { id, providerKey, displayName, status, active, experimental, configurationReference, capabilities: ["CLINICAL_SUMMARY", "EVOLUTION_DRAFT", "TREATMENT_EXPLANATION", "DAILY_OPERATIONAL_SUMMARY", "DOCUMENT_DRAFT"] }
    });
  }

  const aiCapabilities = [
    ["CLINICAL_SUMMARY", "clinical", ["CLINIC_ADMIN", "PROFESSIONAL"], ["patientId", "clinicalRecord"], "clinical_suggestion", 100],
    ["EVOLUTION_DRAFT", "clinical", ["CLINIC_ADMIN", "PROFESSIONAL"], ["patientId", "recentClinicalNotes"], "clinical_suggestion", 100],
    ["TREATMENT_EXPLANATION", "treatments", ["CLINIC_ADMIN", "PROFESSIONAL"], ["patientId", "treatmentPlanId"], "clinical_suggestion", 100],
    ["DAILY_OPERATIONAL_SUMMARY", "dashboard", ["CLINIC_ADMIN"], ["dashboardDate"], "operational_summary", 50],
    ["DOCUMENT_DRAFT", "documents", ["CLINIC_ADMIN", "PROFESSIONAL"], ["patientId", "documentPurpose"], "document_draft", 100]
  ] as const;
  for (const [capability, moduleName, allowedRoles, minimumContext, outputType, usageLimit] of aiCapabilities) {
    await prisma.aICapability.upsert({
      where: { capability },
      update: { module: moduleName, allowedRoles, minimumContext, requiresHumanApproval: true, outputType, enabled: false, compatibleProviders: ["mock"], usageLimit, activePromptVersion: 1 },
      create: { capability, module: moduleName, allowedRoles, minimumContext, requiresHumanApproval: true, outputType, enabled: false, compatibleProviders: ["mock"], usageLimit, activePromptVersion: 1 }
    });
  }

  for (const [capability] of aiCapabilities) {
    await prisma.aIPromptVersion.upsert({
      where: { id: `seed-ai-prompt-${capability.toLowerCase()}-v1` },
      update: {
        name: `Prompt seguro demo ${capability}`,
        systemInstruction: "Eres un copiloto clinico. Responde solo como sugerencia IA, sin diagnosticos definitivos, prescripciones autonomas, acciones financieras ni comandos.",
        template: "Genera una sugerencia IA usando solo el contexto minimo autorizado: {{context.summary}}.",
        allowedVariables: ["context.summary"],
        outputSchema: { type: "object", required: ["content"] },
        active: true,
        deactivatedAt: null
      },
      create: {
        id: `seed-ai-prompt-${capability.toLowerCase()}-v1`,
        capability,
        version: 1,
        name: `Prompt seguro demo ${capability}`,
        systemInstruction: "Eres un copiloto clinico. Responde solo como sugerencia IA, sin diagnosticos definitivos, prescripciones autonomas, acciones financieras ni comandos.",
        template: "Genera una sugerencia IA usando solo el contexto minimo autorizado: {{context.summary}}.",
        allowedVariables: ["context.summary"],
        outputSchema: { type: "object", required: ["content"] },
        active: true,
        createdById: admin.id
      }
    });
  }

  for (const [capability] of aiCapabilities) {
    await prisma.aIPromptVersion.upsert({
      where: { id: `seed-ai-prompt-${capability.toLowerCase()}-v2` },
      update: {
        name: `Prompt productivo seguro ${capability}`,
        systemInstruction: "Eres un copiloto clinico de texto para profesionales. Usa solo el contexto provisto. No inventes. Declara falta de informacion. Evita diagnosticos definitivos, prescripciones, dosis, acciones financieras o modificaciones automaticas. Devuelve contenido claro en espanol con marca Sugerencia IA.",
        template: "Capacidad {{capability}}. Contexto minimo autorizado: {{context.summary}}. Devuelve una respuesta estructurada segun el esquema activo y lista para revision humana.",
        allowedVariables: ["capability", "context.summary"],
        outputSchema: { type: "object", safety: "human_review_required" },
        active: true,
        deactivatedAt: null
      },
      create: {
        id: `seed-ai-prompt-${capability.toLowerCase()}-v2`,
        capability,
        version: 2,
        name: `Prompt productivo seguro ${capability}`,
        systemInstruction: "Eres un copiloto clinico de texto para profesionales. Usa solo el contexto provisto. No inventes. Declara falta de informacion. Evita diagnosticos definitivos, prescripciones, dosis, acciones financieras o modificaciones automaticas. Devuelve contenido claro en espanol con marca Sugerencia IA.",
        template: "Capacidad {{capability}}. Contexto minimo autorizado: {{context.summary}}. Devuelve una respuesta estructurada segun el esquema activo y lista para revision humana.",
        allowedVariables: ["capability", "context.summary"],
        outputSchema: { type: "object", safety: "human_review_required" },
        active: true,
        createdById: admin.id
      }
    });
    await prisma.aICapability.update({ where: { capability }, data: { enabled: false, activePromptVersion: 2 } });
  }

  await prisma.aIFeatureFlag.upsert({
    where: { id: "seed-ai-flag-global-disabled" },
    update: { level: "GLOBAL", mode: "DISABLED", providerPrimary: "mock", providerForbidden: ["openai", "anthropic", "gemini"] },
    create: { id: "seed-ai-flag-global-disabled", level: "GLOBAL", mode: "DISABLED", providerPrimary: "mock", providerForbidden: ["openai", "anthropic", "gemini"] }
  });
  await prisma.aIFeatureFlag.upsert({
    where: { id: "seed-ai-flag-clinic-disabled" },
    update: { organizationId: organization.id, clinicId: clinic.id, level: "CLINIC", mode: "DISABLED", providerPrimary: "mock", changedById: admin.id },
    create: { id: "seed-ai-flag-clinic-disabled", organizationId: organization.id, clinicId: clinic.id, level: "CLINIC", mode: "DISABLED", providerPrimary: "mock", changedById: admin.id }
  });
  await prisma.aIUsageLimit.upsert({
    where: { id: "seed-ai-limit-clinic" },
    update: { organizationId: organization.id, clinicId: clinic.id, scope: "CLINIC", softLimit: 20, hardLimit: 40, active: true },
    create: { id: "seed-ai-limit-clinic", organizationId: organization.id, clinicId: clinic.id, scope: "CLINIC", softLimit: 20, hardLimit: 40, active: true }
  });

  const acceptedSuggestion = await prisma.aISuggestion.upsert({
    where: { id: "seed-ai-suggestion-accepted" },
    update: { organizationId: organization.id, clinicId: clinic.id, patientId: demoPatient.id, capability: "CLINICAL_SUMMARY", provider: "mock", model: "mock-deterministic-v1", promptVersion: 1, contextReference: { patientId: demoPatient.id }, generatedContent: "Sugerencia IA: resumen clinico demo ya revisado por humano.", status: "ACCEPTED_UNCHANGED", requestedById: admin.id, reviewedById: admin.id, finalContent: "Sugerencia IA: resumen clinico demo ya revisado por humano.", reviewedAt: new Date() },
    create: { id: "seed-ai-suggestion-accepted", organizationId: organization.id, clinicId: clinic.id, patientId: demoPatient.id, capability: "CLINICAL_SUMMARY", provider: "mock", model: "mock-deterministic-v1", promptVersion: 1, contextReference: { patientId: demoPatient.id }, generatedContent: "Sugerencia IA: resumen clinico demo ya revisado por humano.", status: "ACCEPTED_UNCHANGED", requestedById: admin.id, reviewedById: admin.id, finalContent: "Sugerencia IA: resumen clinico demo ya revisado por humano.", reviewedAt: new Date() }
  });
  await prisma.aISuggestion.upsert({
    where: { id: "seed-ai-suggestion-rejected" },
    update: { organizationId: organization.id, clinicId: clinic.id, patientId: demoPatient.id, capability: "DOCUMENT_DRAFT", provider: "mock", model: "mock-deterministic-v1", promptVersion: 1, contextReference: { patientId: demoPatient.id }, generatedContent: "Sugerencia IA: borrador documental demo rechazado.", status: "REJECTED", requestedById: admin.id, reviewedById: admin.id, reviewedAt: new Date() },
    create: { id: "seed-ai-suggestion-rejected", organizationId: organization.id, clinicId: clinic.id, patientId: demoPatient.id, capability: "DOCUMENT_DRAFT", provider: "mock", model: "mock-deterministic-v1", promptVersion: 1, contextReference: { patientId: demoPatient.id }, generatedContent: "Sugerencia IA: borrador documental demo rechazado.", status: "REJECTED", requestedById: admin.id, reviewedById: admin.id, reviewedAt: new Date() }
  });
  await prisma.aIUsageRecord.upsert({
    where: { id: "seed-ai-usage-success" },
    update: { organizationId: organization.id, clinicId: clinic.id, userId: admin.id, capability: "CLINICAL_SUMMARY", provider: "mock", model: "mock-deterministic-v1", period: "2026-07", requests: 1, inputUnits: 120, outputUnits: 40, estimatedCost: 0, latencyMs: 20, outcome: "SUCCESS", suggestionId: acceptedSuggestion.id },
    create: { id: "seed-ai-usage-success", organizationId: organization.id, clinicId: clinic.id, userId: admin.id, capability: "CLINICAL_SUMMARY", provider: "mock", model: "mock-deterministic-v1", period: "2026-07", requests: 1, inputUnits: 120, outputUnits: 40, estimatedCost: 0, latencyMs: 20, outcome: "SUCCESS", suggestionId: acceptedSuggestion.id }
  });

  const aiDemoSuggestions = [
    ["seed-ai-summary-demo", "CLINICAL_SUMMARY", "SUGGESTED", "Sugerencia IA: resumen demo de historia clinica con informacion insuficiente marcada para revision."],
    ["seed-ai-evolution-demo", "EVOLUTION_DRAFT", "SUGGESTED", "Sugerencia IA: borrador demo de evolucion basado en notas humanas. Requiere revision profesional."],
    ["seed-ai-treatment-explanation-demo", "TREATMENT_EXPLANATION", "ACCEPTED_UNCHANGED", "Sugerencia IA: explicacion simple demo del tratamiento. Objetivo, etapas, cuidados generales y proximos pasos. No reemplaza la consulta profesional."],
    ["seed-ai-daily-summary-demo", "DAILY_OPERATIONAL_SUMMARY", "SUGGESTED", "Sugerencia IA: resumen operativo demo con prioridades del dia y alertas administrativas."],
    ["seed-ai-document-draft-demo", "DOCUMENT_DRAFT", "REJECTED", "Sugerencia IA: borrador documental demo rechazado para conservar trazabilidad."]
  ] as const;
  for (const [id, capability, status, generatedContent] of aiDemoSuggestions) {
    await prisma.aISuggestion.upsert({
      where: { id },
      update: {
        organizationId: organization.id,
        clinicId: clinic.id,
        patientId: capability === "DAILY_OPERATIONAL_SUMMARY" ? null : demoPatient.id,
        capability,
        provider: "mock",
        model: "mock-deterministic-v1",
        promptVersion: 2,
        contextReference: capability === "TREATMENT_EXPLANATION" ? { patientId: demoPatient.id, treatmentPlanId: demoTreatmentPlan.id } : { patientId: demoPatient.id },
        generatedContent,
        status,
        requestedById: admin.id,
        reviewedById: status === "SUGGESTED" ? null : admin.id,
        finalContent: status === "SUGGESTED" ? null : generatedContent,
        reviewedAt: status === "SUGGESTED" ? null : new Date(),
        sharedWithPatient: capability === "TREATMENT_EXPLANATION",
        sharedWithPatientAt: capability === "TREATMENT_EXPLANATION" ? new Date() : null
      },
      create: {
        id,
        organizationId: organization.id,
        clinicId: clinic.id,
        patientId: capability === "DAILY_OPERATIONAL_SUMMARY" ? null : demoPatient.id,
        capability,
        provider: "mock",
        model: "mock-deterministic-v1",
        promptVersion: 2,
        contextReference: capability === "TREATMENT_EXPLANATION" ? { patientId: demoPatient.id, treatmentPlanId: demoTreatmentPlan.id } : { patientId: demoPatient.id },
        generatedContent,
        status,
        requestedById: admin.id,
        reviewedById: status === "SUGGESTED" ? null : admin.id,
        finalContent: status === "SUGGESTED" ? null : generatedContent,
        reviewedAt: status === "SUGGESTED" ? null : new Date(),
        sharedWithPatient: capability === "TREATMENT_EXPLANATION",
        sharedWithPatientAt: capability === "TREATMENT_EXPLANATION" ? new Date() : null
      }
    });
  }

  const startsAt = new Date();
  startsAt.setDate(startsAt.getDate() + 1);
  startsAt.setHours(10, 0, 0, 0);
  const endsAt = new Date(startsAt.getTime() + 30 * 60 * 1000);

  await prisma.appointment.upsert({
    where: {
      clinicId_professionalId_startsAt: {
        clinicId: clinic.id,
        professionalId: professional.id,
        startsAt
      }
    },
    update: {
      patientId: demoPatient.id,
      organizationId: organization.id,
      endsAt,
      durationMinutes: 30,
      reason: "Control general",
      administrativeNotes: "Cita demo sin datos clinicos sensibles",
      status: "SCHEDULED"
    },
    create: {
      organizationId: organization.id,
      clinicId: clinic.id,
      patientId: demoPatient.id,
      professionalId: professional.id,
      startsAt,
      endsAt,
      durationMinutes: 30,
      reason: "Control general",
      administrativeNotes: "Cita demo sin datos clinicos sensibles"
    }
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
