"use server";

import { redirect } from "next/navigation";

import {
  clearAdminSession,
  createAdminSession,
  isAdminBypassEnabled,
  verifyAdminPassword,
} from "@/lib/auth/admin";
import { createClient } from "@/lib/supabase/server";

export async function signInAsAdmin(formData: FormData) {
  if (!isAdminBypassEnabled()) {
    redirect("/login?error=admin-disabled");
  }

  const password = String(formData.get("password") ?? "");

  if (!verifyAdminPassword(password)) {
    redirect("/login?error=admin");
  }

  await createAdminSession();
  redirect("/dashboard");
}

export async function signOut() {
  await clearAdminSession();

  const supabase = await createClient();

  if (supabase) {
    await supabase.auth.signOut();
  }

  redirect("/");
}
