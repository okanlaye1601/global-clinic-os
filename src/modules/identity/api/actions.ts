"use server";

import { redirect } from "next/navigation";
import { loginWithPassword, logout } from "@/modules/identity/application/auth-service";
import { resolveRequestId } from "@/shared/logging/request-id";

export async function loginAction(formData: FormData) {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");
  await loginWithPassword(email, password, await resolveRequestId());
  redirect("/dashboard");
}

export async function logoutAction() {
  await logout(await resolveRequestId());
  redirect("/login");
}
