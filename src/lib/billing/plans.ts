import type { AppUser } from "@/lib/auth/session";
import { PLANS, type CheckoutPlan } from "@/lib/stripe/config";

export type AccountPlan = "free" | CheckoutPlan | "admin";

export type PlanLimits = {
  documents: number | null;
  generationsPerPeriod: number | null;
  period: "lifetime" | "month";
  label: string;
};

export const PLAN_LIMITS: Record<AccountPlan, PlanLimits> = {
  free: {
    documents: 1,
    generationsPerPeriod: 1,
    period: "lifetime",
    label: "Zdarma",
  },
  monthly: {
    documents: null,
    generationsPerPeriod: PLANS.monthly.generationsPerMonth,
    period: "month",
    label: PLANS.monthly.name,
  },
  semester: {
    documents: null,
    generationsPerPeriod: PLANS.semester.generationsPerMonth,
    period: "month",
    label: PLANS.semester.name,
  },
  admin: {
    documents: null,
    generationsPerPeriod: null,
    period: "month",
    label: "Pro (admin)",
  },
};

export class QuotaExceededError extends Error {
  constructor(
    readonly reason: "documents" | "generations",
    message: string,
  ) {
    super(message);
    this.name = "QuotaExceededError";
  }
}

export function isQuotaExceededError(
  error: unknown,
): error is QuotaExceededError {
  if (error instanceof QuotaExceededError) {
    return true;
  }
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    error.name === "QuotaExceededError" &&
    "reason" in error
  );
}

export function accountPlanFromUser(
  user: AppUser,
  stripePlan: CheckoutPlan | null,
): AccountPlan {
  if (user.isAdmin) {
    return "admin";
  }
  if (!user.isSubscribed) {
    return "free";
  }
  return stripePlan ?? "monthly";
}

export function quotaMessage(
  reason: "documents" | "generations",
  plan: AccountPlan,
) {
  if (reason === "documents") {
    return "Free tarif má 1 dokument. Pro odemkne další nahrávky.";
  }
  if (plan === "free") {
    return "Free tarif má 1 sadu. Pro odemkne další generování.";
  }
  const limit = PLAN_LIMITS[plan].generationsPerPeriod;
  return `V tarifu ${PLAN_LIMITS[plan].label} je ${limit} sad za měsíc. Limit je tentokrát pryč — počkej na další měsíc.`;
}

export function startOfCurrentMonthIso() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), 1).toISOString();
}
