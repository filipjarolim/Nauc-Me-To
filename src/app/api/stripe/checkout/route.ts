import { NextResponse } from "next/server";

import { getAppUrl } from "@/lib/config";
import { getAppUser } from "@/lib/auth/session";
import { createStripeClient } from "@/lib/stripe/client";
import {
  getStripeCheckoutMode,
  getStripePriceId,
  type CheckoutPlan,
} from "@/lib/stripe/config";

function isPlan(value: unknown): value is CheckoutPlan {
  return value === "semester" || value === "monthly";
}

export async function POST(request: Request) {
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
          "Stripe zatím není nastavené. Doplň STRIPE_SECRET_KEY a price IDs do .env.local.",
      },
      { status: 503 },
    );
  }

  let plan: CheckoutPlan | null = null;

  try {
    const body = (await request.json()) as { plan?: unknown };
    if (isPlan(body.plan)) {
      plan = body.plan;
    }
  } catch {
    return NextResponse.json({ error: "Neplatný požadavek." }, { status: 400 });
  }

  if (!plan) {
    return NextResponse.json({ error: "Vyber plán." }, { status: 400 });
  }

  const priceId = getStripePriceId(plan);
  if (!priceId) {
    return NextResponse.json(
      {
        error:
          plan === "semester"
            ? "Chybí STRIPE_PRICE_SEMESTER. Price ID doplníš později v .env.local."
            : "Chybí STRIPE_PRICE_MONTHLY. Price ID doplníš později v .env.local.",
      },
      { status: 503 },
    );
  }

  const origin = getAppUrl();

  const session = await stripe.checkout.sessions.create({
    mode: getStripeCheckoutMode(plan),
    client_reference_id: user.id,
    customer: user.stripeCustomerId ?? undefined,
    customer_email: user.stripeCustomerId ? undefined : user.email,
    line_items: [{ price: priceId, quantity: 1 }],
    success_url: `${origin}/nastaveni?checkout=success`,
    cancel_url: `${origin}/nastaveni?checkout=cancel`,
    metadata: {
      user_id: user.id,
      plan,
    },
  });

  if (!session.url) {
    return NextResponse.json(
      { error: "Stripe nevrátil checkout URL." },
      { status: 500 },
    );
  }

  return NextResponse.json({ url: session.url });
}
