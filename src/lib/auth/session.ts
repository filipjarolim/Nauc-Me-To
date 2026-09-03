import { ADMIN_EMAIL, ADMIN_USER_ID, isAdminSession } from "@/lib/auth/admin";
import { createClient } from "@/lib/supabase/server";

export type AppUser = {
  id: string;
  email: string;
  isAdmin: boolean;
  isSubscribed: boolean;
  freeCreditsUsed: number;
  stripeCustomerId: string | null;
};

export async function getAppUser(): Promise<AppUser | null> {
  if (await isAdminSession()) {
    return {
      id: ADMIN_USER_ID,
      email: ADMIN_EMAIL,
      isAdmin: true,
      isSubscribed: true,
      freeCreditsUsed: 0,
      stripeCustomerId: null,
    };
  }

  const supabase = await createClient();

  if (!supabase) {
    return null;
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("email, is_subscribed, free_credits_used, stripe_customer_id")
    .eq("id", user.id)
    .maybeSingle();

  return {
    id: user.id,
    email: profile?.email ?? user.email ?? "uživatel",
    isAdmin: false,
    isSubscribed: profile?.is_subscribed ?? false,
    freeCreditsUsed: profile?.free_credits_used ?? 0,
    stripeCustomerId: profile?.stripe_customer_id ?? null,
  };
}
