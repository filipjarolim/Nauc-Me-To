import Stripe from "stripe";

import { getStripeSecretKey } from "@/lib/stripe/config";

export function createStripeClient() {
  const secret = getStripeSecretKey();

  if (!secret) {
    return null;
  }

  return new Stripe(secret);
}
