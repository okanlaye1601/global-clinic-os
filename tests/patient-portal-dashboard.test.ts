import { describe, expect, it } from "vitest";
import {
  averageTreatmentProgress,
  buildPortalNotifications,
  calculatePortalBalance,
  patientInitials,
  splitPortalAppointments,
  treatmentProgress
} from "@/modules/patient-portal/domain/portal";

describe("smart patient portal dashboard", () => {
  it("splits upcoming and history appointments without exposing cancelled as upcoming", () => {
    const now = new Date("2026-07-31T12:00:00.000Z");
    const appointments = [
      { startsAt: new Date("2026-07-31T14:00:00.000Z"), status: "CONFIRMED" },
      { startsAt: new Date("2026-07-31T15:00:00.000Z"), status: "CANCELLED" },
      { startsAt: new Date("2026-07-30T15:00:00.000Z"), status: "COMPLETED" }
    ];

    const result = splitPortalAppointments(appointments, now);

    expect(result.upcoming).toHaveLength(1);
    expect(result.history).toHaveLength(2);
    expect(result.nextAppointment?.status).toBe("CONFIRMED");
  });

  it("calculates pending balance from accepted and partial budgets only", () => {
    const balance = calculatePortalBalance([
      { status: "ACCEPTED", total: 1000, currency: "ARS", items: [], payments: [{ status: "COMPLETED", amount: 350 }] },
      {
        status: "PARTIALLY_ACCEPTED",
        total: 2000,
        currency: "ARS",
        items: [{ status: "ACCEPTED", total: 700 }, { status: "REJECTED", total: 900 }],
        payments: [{ status: "COMPLETED", amount: 200 }]
      },
      { status: "SENT", total: 5000, currency: "ARS", items: [], payments: [] }
    ]);

    expect(balance).toBe(1150);
  });

  it("calculates treatment progress and patient initials", () => {
    expect(treatmentProgress({ procedures: [{ status: "COMPLETED" }, { status: "PENDING" }, { status: "COMPLETED" }] })).toBe(67);
    expect(averageTreatmentProgress([{ procedures: [{ status: "COMPLETED" }] }, { procedures: [{ status: "PENDING" }] }])).toBe(50);
    expect(patientInitials("Ana", "Perez")).toBe("AP");
  });

  it("builds lightweight notifications from existing data", () => {
    const notifications = buildPortalNotifications({
      nextAppointment: { startsAt: new Date(), status: "CONFIRMED" },
      documents: [{ updatedAt: new Date(), informedConsent: { status: "PENDING" } }],
      budgets: [{ status: "SENT", total: 1000, currency: "ARS", items: [], payments: [] }],
      payments: [{ status: "COMPLETED", amount: 100, paidAt: new Date() }]
    });

    expect(notifications.map((notification) => notification.title)).toContain("Consentimiento pendiente");
    expect(notifications).toHaveLength(5);
  });
});
