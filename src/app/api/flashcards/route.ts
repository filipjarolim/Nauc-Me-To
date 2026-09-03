import { NextResponse } from "next/server";

import {
  getRetryAfterSeconds,
  isNetworkDeniedError,
  isRateLimitError,
  toUserFacingLlmError,
} from "@/lib/ai/providers";
import { runFlashcardsPipeline } from "@/lib/ai/pipeline";
import { getAppUser } from "@/lib/auth/session";

export const maxDuration = 120;

export async function POST(request: Request) {
  const user = await getAppUser();

  if (!user) {
    return NextResponse.json({ error: "Nejsi přihlášený." }, { status: 401 });
  }

  let documentId = "";

  try {
    const body = (await request.json()) as { documentId?: unknown };
    documentId = typeof body.documentId === "string" ? body.documentId : "";
  } catch {
    return NextResponse.json({ error: "Neplatný požadavek." }, { status: 400 });
  }

  if (!documentId) {
    return NextResponse.json({ error: "Chybí documentId." }, { status: 400 });
  }

  try {
    const { kit } = await runFlashcardsPipeline(user, documentId);
    return NextResponse.json({
      ok: true,
      count: kit.flashcards.length,
    });
  } catch (error) {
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
            : message.includes("Nejdřív")
              ? 400
              : 500;

    return NextResponse.json(
      {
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
