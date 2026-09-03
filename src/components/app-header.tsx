import { Nav } from "@/components/nav";
import { getAppUser } from "@/lib/auth/session";
import { isStripeConfigured } from "@/lib/stripe/config";

export async function AppHeader() {
  const user = await getAppUser();

  return (
    <Nav
      email={user?.email ?? null}
      isAdmin={user?.isAdmin ?? false}
      isSubscribed={user?.isSubscribed ?? false}
      stripeReady={isStripeConfigured()}
    />
  );
}
