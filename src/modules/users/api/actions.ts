"use server";

import { revalidatePath } from "next/cache";
import { requireAuthenticatedContext } from "@/modules/identity/application/session-read-service";
import { createTenantUser } from "@/modules/users/application/user-service";
import { resolveRequestId } from "@/shared/logging/request-id";

export async function createUserAction(formData: FormData) {
  const { session, tenant } = await requireAuthenticatedContext();
  await createTenantUser(tenant, session.userId, await resolveRequestId(), {
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? ""),
    roleCode: String(formData.get("roleCode") ?? "") as never,
    password: String(formData.get("password") ?? "")
  });
  revalidatePath("/users");
}
