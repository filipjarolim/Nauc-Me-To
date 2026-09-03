import { notFound } from "next/navigation";

import { GenerateKit } from "@/components/generate-kit";
import { KitWorkspace } from "@/components/kit-workspace";
import { isLlmConfigured } from "@/lib/config";
import { getAppUser } from "@/lib/auth/session";
import {
  fileBaseName,
  kindFromFileName,
} from "@/lib/documents/file-types";
import {
  getDocumentForUser,
  getKitForDocument,
} from "@/lib/documents/repository";
import { isStripeConfigured } from "@/lib/stripe/config";
import { extractStudyVisuals } from "@/lib/visuals";

type KitPageProps = {
  params: Promise<{ id: string }>;
};

export default async function KitPage({ params }: KitPageProps) {
  const { id } = await params;
  const user = await getAppUser();

  if (!user) {
    notFound();
  }

  const document = await getDocumentForUser(user, id);

  if (!document) {
    notFound();
  }

  const kit = await getKitForDocument(user, document.id);
  const fileName = fileBaseName(document.file_path);
  const kind = kindFromFileName(document.file_path);
  const hasVisuals = kit
    ? extractStudyVisuals(kit.cheat_sheet).length > 0
    : false;

  return (
    <KitWorkspace
      documentId={document.id}
      title={document.title}
      fileName={fileName}
      kind={kind}
      questions={kit?.quiz_data ?? null}
      cheatSheet={kit?.cheat_sheet ?? null}
      flashcards={kit?.flashcards ?? null}
      notes={document.notes ?? ""}
      shareToken={kit?.share_token ?? null}
      hasVisuals={hasVisuals}
    >
      {kit ? null : (
        <GenerateKit
          documentId={document.id}
          ready={isLlmConfigured()}
          stripeReady={isStripeConfigured()}
        />
      )}
    </KitWorkspace>
  );
}
