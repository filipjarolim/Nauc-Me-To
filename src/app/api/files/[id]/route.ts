import { NextResponse } from "next/server";

import { getAppUser } from "@/lib/auth/session";
import { extractStudyPages, extractStudyText } from "@/lib/documents/extract";
import {
  fileBaseName,
  kindFromFileName,
  mimeForFile,
} from "@/lib/documents/file-types";
import {
  getDocumentBytes,
  getDocumentForUser,
} from "@/lib/documents/repository";

function contentDisposition(fileName: string, download: boolean) {
  const ascii = fileName.replace(/[^\x20-\x7E]/g, "_") || "soubor";
  const mode = download ? "attachment" : "inline";
  return `${mode}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getAppUser();

  if (!user) {
    return NextResponse.json({ error: "Nejsi přihlášený." }, { status: 401 });
  }

  const { id } = await params;
  const document = await getDocumentForUser(user, id);

  if (!document) {
    return NextResponse.json({ error: "Dokument nebyl nalezen." }, { status: 404 });
  }

  const kind = kindFromFileName(document.file_path);
  if (!kind) {
    return NextResponse.json({ error: "Neznámý typ souboru." }, { status: 415 });
  }

  const fileName = fileBaseName(document.file_path);
  const url = new URL(request.url);
  const extract = url.searchParams.get("extract") === "1";
  const download = url.searchParams.get("download") === "1";
  const pages = url.searchParams.get("pages") === "1";

  try {
    const bytes = await getDocumentBytes(user, document);

    if (pages) {
      const extracted = await extractStudyPages(bytes, kind);
      return NextResponse.json({ pages: extracted });
    }

    if (extract) {
      const { text } = await extractStudyText(bytes, kind);
      return new NextResponse(text, {
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "private, no-store",
        },
      });
    }

    return new NextResponse(bytes, {
      headers: {
        "Content-Type": mimeForFile(fileName, kind),
        "Content-Disposition": contentDisposition(fileName, download),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Soubor nejde načíst." }, { status: 500 });
  }
}
