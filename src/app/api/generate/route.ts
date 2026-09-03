import { NextResponse } from "next/server";

import {
  getRetryAfterSeconds,
  isNetworkDeniedError,
  isRateLimitError,
  toUserFacingLlmError,
} from "@/lib/ai/providers";
import { runExamKitPipeline } from "@/lib/ai/pipeline";
import { getAppUser } from "@/lib/auth/session";
import { isQuotaExceededError } from "@/lib/billing/plans";

export const maxDuration = 120;

export async function POST(request: Request) {
  const user = await getAppUser();

  if (!user) {
    return NextResponse.json(
      { ok: false, error: "Nejsi přihlášený." },
      { status: 401 },
    );
  }

  let documentId = "";

  try {
    const body = (await request.json()) as { documentId?: unknown };
    documentId = typeof body.documentId === "string" ? body.documentId : "";
  } catch {
    return NextResponse.json(
      { ok: false, error: "Neplatný požadavek." },
      { status: 400 },
    );
  }

  if (!documentId) {
    return NextResponse.json(
      { ok: false, error: "Chybí documentId." },
      { status: 400 },
    );
  }

  try {
    const { kit, reused } = await runExamKitPipeline(user, documentId);
    return NextResponse.json({
      ok: true,
      reused,
      kitId: kit.id,
      questionCount: kit.quiz_data.length,
    });
  } catch (error) {
    if (isQuotaExceededError(error)) {
      return NextResponse.json(
        {
          ok: false,
          error: error.message,
          code: "quota",
          reason: error.reason,
        },
        { status: 402 },
      );
    }

    const message = toUserFacingLlmError(error);
    const networkBlocked = isNetworkDeniedError(error);
    const rateLimited = isRateLimitError(error);
    const retryAfter = rateLimited ? getRetryAfterSeconds(error) : undefined;
    const status =
      message.includes("API_KEY")
        ? 503
        : networkBlocked
          ? 403
          : rateLimited
            ? 429
            : 500;
    return NextResponse.json(
      {
        ok: false,
        error: message,
        code: networkBlocked
          ? "network_blocked"
          : rateLimited
            ? "rate_limited"
            : undefined,
        retryAfter,
      },
      { status },
    );
  }
}
