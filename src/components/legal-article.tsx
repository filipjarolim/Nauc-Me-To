import type { ReactNode } from "react";
import Link from "next/link";

import { APP_NAME } from "@/lib/app";

export function LegalArticle({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-5 py-10">
      <Link
        href="/"
        className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        {APP_NAME}
      </Link>
      <h1 className="mt-4 font-heading text-3xl tracking-tight">{title}</h1>
      <div className="mt-8 max-w-prose space-y-4 text-[0.95rem] leading-7 text-muted-foreground">
        {children}
      </div>
    </main>
  );
}
