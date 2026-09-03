import type { AppUser } from "@/lib/auth/session";
import {
  PLAN_LIMITS,
  QuotaExceededError,
  quotaMessage,
  startOfCurrentMonthIso,
  type AccountPlan,
} from "@/lib/billing/plans";
import {
  countUserDocuments,
  countUserKitsSince,
  incrementFreeCredits,
} from "@/lib/documents/repository";
import {
  readLocalUsage,
  writeLocalUsage,
  type UsageEvent,
} from "@/lib/documents/local-store";
import type { LlmProviderId } from "@/lib/ai/providers";

export type UsageCounts = {
  documentsUsed: number;
  documentsLimit: number | null;
  generationsUsed: number;
  generationsLimit: number | null;
  periodLabel: string;
  canUpload: boolean;
  canGenerate: boolean;
  lastGeneration: {
    createdAt: string;
    provider: string;
    model: string;
  } | null;
};

function generationSinceIso(plan: AccountPlan) {
  return PLAN_LIMITS[plan].period === "lifetime" ? null : startOfCurrentMonthIso();
}

export async function collectUsage(
  user: AppUser,
  plan: AccountPlan,
): Promise<UsageCounts> {
  const limits = PLAN_LIMITS[plan];
  const sinceIso = generationSinceIso(plan);
  const [documentsUsed, kitsUsed, events] = await Promise.all([
    countUserDocuments(user),
    countUserKitsSince(user, sinceIso),
    readLocalUsage(),
  ]);

  const userEvents = events
    .filter((event) => event.user_id === user.id)
    .filter((event) => !sinceIso || event.created_at >= sinceIso)
    .sort((left, right) => left.created_at.localeCompare(right.created_at));
  const generationsUsed = Math.max(kitsUsed, userEvents.length);
  const last = [...events]
    .filter((event) => event.user_id === user.id)
    .sort((left, right) => right.created_at.localeCompare(left.created_at))[0];

  return {
    documentsUsed,
    documentsLimit: limits.documents,
    generationsUsed,
    generationsLimit: limits.generationsPerPeriod,
    periodLabel: limits.period === "lifetime" ? "celkem" : "tento měsíc",
    canUpload:
      limits.documents === null || documentsUsed < limits.documents,
    canGenerate:
      limits.generationsPerPeriod === null ||
      generationsUsed < limits.generationsPerPeriod,
    lastGeneration: last
      ? {
          createdAt: last.created_at,
          provider: last.provider,
          model: last.model,
        }
      : null,
  };
}

export function formatGenerationUsage(usage: Pick<
  UsageCounts,
  "generationsUsed" | "generationsLimit" | "periodLabel"
>) {
  if (usage.generationsLimit === null) {
    return `${usage.generationsUsed} sad ${usage.periodLabel}`;
  }
  return `${usage.generationsUsed} / ${usage.generationsLimit} sad ${usage.periodLabel}`;
}

export function formatDocumentUsage(usage: Pick<
  UsageCounts,
  "documentsUsed" | "documentsLimit"
>) {
  if (usage.documentsLimit === null) {
    return `${usage.documentsUsed} · neomezeně`;
  }
  return `${usage.documentsUsed} / ${usage.documentsLimit}`;
}

export async function assertCanGenerate(user: AppUser, plan: AccountPlan) {
  if (PLAN_LIMITS[plan].generationsPerPeriod === null) {
    return;
  }

  const usage = await collectUsage(user, plan);
  if (!usage.canGenerate) {
    throw new QuotaExceededError(
      "generations",
      quotaMessage("generations", plan),
    );
  }
}

export async function recordGeneration(
  user: AppUser,
  event: {
    documentId: string;
    provider: LlmProviderId;
    model: string;
    sourceChars: number;
  },
) {
  const entry: UsageEvent = {
    id: crypto.randomUUID(),
    user_id: user.id,
    document_id: event.documentId,
    created_at: new Date().toISOString(),
    provider: event.provider,
    model: event.model,
    source_chars: event.sourceChars,
  };

  const events = await readLocalUsage();
  events.push(entry);
  await writeLocalUsage(events);
  await incrementFreeCredits(user);
}
