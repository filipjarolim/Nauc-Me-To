import { notFound } from "next/navigation";

import { KitWorkspace } from "@/components/kit-workspace";
import {
  getSharedDocumentTitle,
  getSharedKitByToken,
} from "@/lib/documents/repository";
import { extractStudyVisuals } from "@/lib/visuals";

type SharePageProps = {
  params: Promise<{ token: string }>;
};

export default async function SharePage({ params }: SharePageProps) {
  const { token } = await params;
  const kit = await getSharedKitByToken(token);

  if (!kit || !kit.share_token) {
    notFound();
  }

  const title = await getSharedDocumentTitle(kit.document_id, kit.user_id);
  const hasVisuals = extractStudyVisuals(kit.cheat_sheet).length > 0;

  return (
    <KitWorkspace
      documentId={kit.document_id}
      title={title}
      fileName="sdílená-sada"
      kind={null}
      questions={kit.quiz_data}
      cheatSheet={kit.cheat_sheet}
      flashcards={kit.flashcards}
      shareToken={kit.share_token}
      hasVisuals={hasVisuals}
      readOnly
      showSource={false}
      showNotes={false}
    />
  );
}
