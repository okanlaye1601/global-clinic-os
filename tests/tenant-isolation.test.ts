import { describe, expect, it } from "vitest";
import { AccessDeniedError } from "@/shared/errors/app-error";
import { assertSameTenant, type TenantContext } from "@/shared/tenant/tenant-context";

describe("tenant isolation", () => {
  it("rejects access to a resource from another clinic", () => {
    const tenant: TenantContext = {
      organizationId: "org_1",
      clinicId: "clinic_a",
      membershipId: "membership_1",
      roleCode: "CLINIC_ADMIN"
    };

    expect(() => assertSameTenant("clinic_b", tenant)).toThrow(AccessDeniedError);
  });

  it("allows access when the resource belongs to the active clinic", () => {
    const tenant: TenantContext = {
      organizationId: "org_1",
      clinicId: "clinic_a",
      membershipId: "membership_1",
      roleCode: "CLINIC_ADMIN"
    };

    expect(() => assertSameTenant("clinic_a", tenant)).not.toThrow();
  });
});
