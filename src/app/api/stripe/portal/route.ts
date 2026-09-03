import { NextResponse } from "next/server";

import { getAppUrl } from "@/lib/config";
import { getAppUser } from "@/lib/auth/session";
import { createStripeClient } from "@/lib/stripe/client";

export async function POST() {
  const user = await getAppUser();

  if (!user) {
    return NextResponse.json(
      { error: "Nejsi přihlášený." },
      { status: 401 },
    );
  }

  const stripe = createStripeClient();
  if (!stripe) {
    return NextResponse.json(
      {
        error:
          "Stripe zatím není nastavené. Customer Portal zapneš až s STRIPE_SECRET_KEY.",
      },
      { status: 503 },
    );
  }

  if (!user.stripeCustomerId) {
    return NextResponse.json(
      { error: "Účet zatím nemá Stripe customer ID." },
      { status: 400 },
    );
  }

  const session = await stripe.billingPortal.sessions.create({
    customer: user.stripeCustomerId,
    return_url: `${getAppUrl()}/nastaveni`,
  });

  return NextResponse.json({ url: session.url });
}
