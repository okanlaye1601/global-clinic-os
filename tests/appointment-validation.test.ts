import { describe, expect, it } from "vitest";
import { appointmentInputSchema, assertAppointmentTransition, calculateEndsAt, canTransitionAppointment, overlaps } from "@/modules/scheduling/domain/appointment";

describe("appointment validation", () => {
  it("calculates appointment end time from duration", () => {
    const startsAt = new Date("2030-01-01T10:00:00.000Z");
    expect(calculateEndsAt(startsAt, 45).toISOString()).toBe("2030-01-01T10:45:00.000Z");
  });

  it("detects overlapping appointment ranges", () => {
    expect(overlaps(
      new Date("2030-01-01T10:00:00.000Z"),
      new Date("2030-01-01T10:30:00.000Z"),
      new Date("2030-01-01T10:15:00.000Z"),
      new Date("2030-01-01T10:45:00.000Z")
    )).toBe(true);

    expect(overlaps(
      new Date("2030-01-01T10:00:00.000Z"),
      new Date("2030-01-01T10:30:00.000Z"),
      new Date("2030-01-01T10:30:00.000Z"),
      new Date("2030-01-01T11:00:00.000Z")
    )).toBe(false);
  });

  it("rejects invalid duration and status", () => {
    const result = appointmentInputSchema.safeParse({
      patientId: "patient_1",
      professionalId: "user_1",
      clinicId: "clinic_1",
      startsAt: "2030-01-01T10:00:00.000Z",
      durationMinutes: 5,
      reason: "Control",
      status: "UNKNOWN"
    });

    expect(result.success).toBe(false);
  });

  it("validates real clinical appointment transitions", () => {
    expect(canTransitionAppointment("CONFIRMED", "WAITING")).toBe(true);
    expect(canTransitionAppointment("WAITING", "IN_PROGRESS")).toBe(true);
    expect(canTransitionAppointment("IN_PROGRESS", "COMPLETED")).toBe(true);
    expect(() => assertAppointmentTransition("COMPLETED", "WAITING")).toThrow("Transicion");
  });
});
