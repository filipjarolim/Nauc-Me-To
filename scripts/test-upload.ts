import { readFileSync } from "node:fs";

import { ADMIN_EMAIL, ADMIN_USER_ID } from "../src/lib/auth/admin";
import { saveUploadedStudyFile } from "../src/lib/documents/repository";
import { collectUsage } from "../src/lib/billing/usage";

async function main() {
  const user = {
    id: ADMIN_USER_ID,
    email: ADMIN_EMAIL,
    isAdmin: true,
    isSubscribed: true,
    freeCreditsUsed: 0,
    stripeCustomerId: null,
  };

  const usage = await collectUsage(user, "admin");
  console.log("canUpload:", usage.canUpload, "docs:", usage.documentsUsed);

  const pdf = readFileSync(
    ".data/study-docs/local-admin/b7e69fe7-6cce-4b69-8dfc-4697fe49112c/Funkce_II_mat_6.pdf",
  );
  const file = new File([pdf], "test-upload.pdf", { type: "application/pdf" });

  const document = await saveUploadedStudyFile(user, file, null);
  console.log("ok:", document.id, document.title);
}

void main().catch((error) => {
  console.error("FAIL:", error instanceof Error ? error.message : error);
  process.exit(1);
});
