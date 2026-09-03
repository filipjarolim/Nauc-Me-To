import Link from "next/link";

import { DashboardBoard } from "@/components/dashboard-board";
import { formatGenerationUsage } from "@/lib/billing/usage";
import { getAppUser } from "@/lib/auth/session";
import { listDashboardItems, listFolders } from "@/lib/documents/repository";
import { getBillingSnapshot } from "@/lib/stripe/billing";

type DashboardPageProps = {
  searchParams: Promise<{ checkout?: string; slozka?: string }>;
};

export default async function DashboardPage({
  searchParams,
}: DashboardPageProps) {
  const user = await getAppUser();

  if (!user) {
    return null;
  }

  const { checkout, slozka } = await searchParams;
  const [items, folders, billing] = await Promise.all([
    listDashboardItems(user),
    listFolders(user),
    getBillingSnapshot(user),
  ]);
  const folderId =
    slozka && folders.some((folder) => folder.id === slozka) ? slozka : null;

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-8 pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-5 sm:py-10">
      <h1 className="fx-in font-heading text-3xl tracking-tight">Materiály</h1>
      <p className="text-sm text-muted-foreground">
        {formatGenerationUsage(billing)}
        {" · "}
        {billing.planId === "free" ? (
          <Link
            href="/cenik"
            className="underline-offset-4 hover:text-foreground hover:underline"
          >
            Pro od 149 Kč
          </Link>
        ) : (
          billing.planLabel
        )}
      </p>

      {checkout === "success" ? (
        <p className="text-sm">Platba prošla.</p>
      ) : null}
      {checkout === "cancel" ? (
        <p className="text-sm text-muted-foreground">Platba zrušena.</p>
      ) : null}

      <DashboardBoard
        items={items}
        folders={folders}
        activeId={folderId}
        canUpload={billing.canUpload}
        stripeReady={billing.stripeReady}
      />
    </main>
  );
}
