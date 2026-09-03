export type CheckoutPlan = "semester" | "monthly";

export const PLANS = {
  semester: {
    id: "semester" as const,
    name: "Semestr",
    price: "290 Kč",
    period: "4 měsíce",
    note: "Zkouškové období",
    generationsPerMonth: 80,
    perk: "80 sad za měsíc · neomezené dokumenty",
  },
  monthly: {
    id: "monthly" as const,
    name: "Měsíc",
    price: "149 Kč",
    period: "měsíčně",
    note: "Když stačí krátce",
    generationsPerMonth: 40,
    perk: "40 sad za měsíc · neomezené dokumenty",
  },
} as const;

export type PlanId = keyof typeof PLANS;

export function getStripeSecretKey() {
  return process.env.STRIPE_SECRET_KEY?.trim() || null;
}

export function getStripeWebhookSecret() {
  return process.env.STRIPE_WEBHOOK_SECRET?.trim() || null;
}

export function getStripePriceId(plan: CheckoutPlan) {
  const key =
    plan === "semester"
      ? process.env.STRIPE_PRICE_SEMESTER
      : process.env.STRIPE_PRICE_MONTHLY;
  return key?.trim() || null;
}

export function isStripeConfigured() {
  return Boolean(
    getStripeSecretKey() &&
      (getStripePriceId("semester") || getStripePriceId("monthly")),
  );
}

export function getStripeCheckoutMode(plan: CheckoutPlan) {
  return plan === "monthly" ? "subscription" : "payment";
}
