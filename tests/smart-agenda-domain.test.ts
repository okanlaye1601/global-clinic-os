import { AppointmentStatus } from "@prisma/client";
import { describe, expect, it } from "vitest";
import { appointmentStatusPresentation, selectedAppointmentHref } from "@/modules/scheduling/domain/smart-agenda";

describe("smart agenda domain", () => {
  it("has presentation metadata for every appointment status", () => {
    for (const status of Object.values(AppointmentStatus)) {
      expect(appointmentStatusPresentation[status].label.length).toBeGreaterThan(0);
      expect(appointmentStatusPresentation[status].signal.length).toBeGreaterThan(0);
    }
  });

  it("builds selected appointment urls preserving filters", () => {
    const params = new URLSearchParams({ view: "day", from: "2030-01-01" });
    expect(selectedAppointmentHref(params, "appt_1")).toBe("/schedule?view=day&from=2030-01-01&selected=appt_1");
  });
});
