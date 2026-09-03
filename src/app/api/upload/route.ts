import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";

import { getAppUser } from "@/lib/auth/session";
import { processStudyUpload } from "@/lib/documents/upload";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const user = await getAppUser();
  const formData = await request.formData();
  const file = formData.get("file");
  const folderValue = formData.get("folderId");
  const folderId =
    typeof folderValue === "string" && folderValue.trim()
      ? folderValue.trim()
      : null;

  if (!(file instanceof File)) {
    return NextResponse.json(
      {
        ok: false,
        error: "invalid",
        message: "Vyber soubor.",
      },
      { status: 400 },
    );
  }

  const result = await processStudyUpload(user, file, folderId);

  if (result.ok) {
    revalidatePath("/dashboard");
    return NextResponse.json(result);
  }

  const status =
    result.error === "unauthenticated"
      ? 401
      : result.error === "paywall"
        ? 402
        : result.error === "too-large"
          ? 413
          : result.error === "invalid"
            ? 400
            : 500;

  return NextResponse.json(result, { status });
}
