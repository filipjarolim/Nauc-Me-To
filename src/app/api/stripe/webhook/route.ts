import { NextResponse } from "next/server";
import type Stripe from "stripe";

import { createStripeClient } from "@/lib/stripe/client";
import { getStripeWebhookSecret } from "@/lib/stripe/config";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

async function markSubscribed(input: {
  userId?: string | null;
  customerId?: string | null;
  subscriptionId?: string | null;
}) {
  const admin = createAdminClient();
  if (!admin) {
    throw new Error(
      "Webhook nemá SUPABASE_SERVICE_ROLE_KEY. Stav předplatného se neuloží, dokud klíč nedoplníš.",
    );
  }

  const patch = {
    is_subscribed: true,
    stripe_customer_id: input.customerId ?? undefined,
    stripe_subscription_id: input.subscriptionId ?? undefined,
  };

  if (input.userId) {
    const { error } = await admin
      .from("profiles")
      .update(patch)
      .eq("id", input.userId);
    if (error) {
      throw new Error(error.message);
    }
    return;
  }

  if (input.customerId) {
    const { error } = await admin
      .from("profiles")
      .update(patch)
      .eq("stripe_customer_id", input.customerId);
    if (error) {
      throw new Error(error.message);
    }
  }
}

async function markUnsubscribed(customerId: string) {
  const admin = createAdminClient();
  if (!admin) {
    throw new Error(
      "Webhook nemá SUPABASE_SERVICE_ROLE_KEY. Stav předplatného se neuloží, dokud klíč nedoplníš.",
    );
  }

  const { error } = await admin
    .from("profiles")
    .update({
      is_subscribed: false,
      stripe_subscription_id: null,
    })
    .eq("stripe_customer_id", customerId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function POST(request: Request) {
  const stripe = createStripeClient();
  const webhookSecret = getStripeWebhookSecret();

  if (!stripe || !webhookSecret) {
    return NextResponse.json(
      {
        error:
          "Stripe webhook zatím není nastavený. Doplň STRIPE_SECRET_KEY a STRIPE_WEBHOOK_SECRET.",
      },
      { status: 503 },
    );
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Chybí Stripe signature." }, { status: 400 });
  }

  const payload = await request.text();

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(payload, signature, webhookSecret);
  } catch {
    return NextResponse.json({ error: "Neplatný Stripe podpis." }, { status: 400 });
  }

  try {
    if (event.type === "checkout.session.completed") {
      const session = event.data.object;
      const customerId =
        typeof session.customer === "string" ? session.customer : null;
      const subscriptionId =
        typeof session.subscription === "string" ? session.subscription : null;

      await markSubscribed({
        userId: session.client_reference_id ?? session.metadata?.user_id,
        customerId,
        subscriptionId,
      });
    }

    if (event.type === "customer.subscription.deleted") {
      const subscription = event.data.object;
      const customerId =
        typeof subscription.customer === "string" ? subscription.customer : null;
      if (customerId) {
        await markUnsubscribed(customerId);
      }
    }
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Webhook processing failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
