import type { AppUser } from "@/lib/auth/session";
import {
  PLAN_LIMITS,
  accountPlanFromUser,
  type AccountPlan,
} from "@/lib/billing/plans";
import { collectUsage, type UsageCounts } from "@/lib/billing/usage";
import { createStripeClient } from "@/lib/stripe/client";
import {
  getStripePriceId,
  isStripeConfigured,
  PLANS,
  type CheckoutPlan,
} from "@/lib/stripe/config";

const STATUS_LABELS: Record<string, string> = {
  active: "Aktivní",
  trialing: "Zkušební období",
  past_due: "Platba selhala",
  canceled: "Zrušené",
  unpaid: "Nezaplacené",
  incomplete: "Nedokončené",
  incomplete_expired: "Vypršelo",
  paused: "Pozastavené",
};

export type BillingSnapshot = {
  isSubscribed: boolean;
  isAdmin: boolean;
  freeCreditsUsed: number;
  stripeReady: boolean;
  canManageBilling: boolean;
  planId: AccountPlan;
  planLabel: string;
  statusLabel: string | null;
  periodEndLabel: string | null;
  cancelAtPeriodEnd: boolean;
} & UsageCounts;

function formatDate(unix: number) {
  return new Intl.DateTimeFormat("cs-CZ", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(unix * 1000));
}

function planLabelFor(planId: AccountPlan, stripePlan: CheckoutPlan | null) {
  if (planId === "admin") {
    return PLAN_LIMITS.admin.label;
  }
  if (stripePlan) {
    const plan = PLANS[stripePlan];
    return `${plan.name} · ${plan.price}`;
  }
  if (planId === "free") {
    return PLAN_LIMITS.free.label;
  }
  return PLAN_LIMITS[planId].label;
}

type StripeSubscriptionView = {
  plan: CheckoutPlan | null;
  isSubscribed: boolean;
  status: string;
  periodEnd: number | null;
  cancelAtPeriodEnd: boolean;
};

async function loadStripeSubscription(
  user: AppUser,
): Promise<StripeSubscriptionView | null> {
  if (!user.stripeCustomerId || !isStripeConfigured()) {
    return null;
  }

  const stripe = createStripeClient();
  if (!stripe) {
    return null;
  }

  try {
    const subscriptions = await stripe.subscriptions.list({
      customer: user.stripeCustomerId,
      status: "all",
      limit: 8,
    });
    const current =
      subscriptions.data.find(
        (item) => item.status === "active" || item.status === "trialing",
      ) ??
      subscriptions.data.find((item) => item.status === "past_due") ??
      subscriptions.data[0];

    if (!current) {
      return null;
    }

    const priceId = current.items.data[0]?.price?.id ?? null;
    const semesterId = getStripePriceId("semester");
    const monthlyId = getStripePriceId("monthly");
    const plan: CheckoutPlan | null =
      priceId && priceId === monthlyId
        ? "monthly"
        : priceId && priceId === semesterId
          ? "semester"
          : null;

    return {
      plan,
      isSubscribed:
        current.status === "active" || current.status === "trialing",
      status: current.status,
      periodEnd: current.items.data[0]?.current_period_end ?? null,
      cancelAtPeriodEnd: current.cancel_at_period_end,
    };
  } catch {
    return null;
  }
}

export async function readActiveStripePlan(
  user: AppUser,
): Promise<CheckoutPlan | null> {
  const current = await loadStripeSubscription(user);
  return current?.plan ?? null;
}

export async function getBillingSnapshot(user: AppUser): Promise<BillingSnapshot> {
  const stripeReady = isStripeConfigured();
  const stripe = await loadStripeSubscription(user);
  const subscribed = Boolean(
    user.isAdmin || user.isSubscribed || stripe?.isSubscribed,
  );
  const planId = accountPlanFromUser(
    { ...user, isSubscribed: subscribed },
    stripe?.plan ?? null,
  );
  const usage = await collectUsage(user, planId);

  return {
    isSubscribed: subscribed,
    isAdmin: user.isAdmin,
    freeCreditsUsed: user.freeCreditsUsed,
    stripeReady,
    canManageBilling: Boolean(user.stripeCustomerId && stripeReady),
    planId,
    planLabel: planLabelFor(planId, stripe?.plan ?? null),
    statusLabel:
      user.isAdmin || subscribed
        ? stripe
          ? (STATUS_LABELS[stripe.status] ?? stripe.status)
          : "Aktivní"
        : null,
    periodEndLabel: stripe?.periodEnd ? formatDate(stripe.periodEnd) : null,
    cancelAtPeriodEnd: stripe?.cancelAtPeriodEnd ?? false,
    ...usage,
  };
}
