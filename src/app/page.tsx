import Link from "next/link";

import { AdminSignIn } from "@/components/admin-sign-in";
import { SketchNotebook } from "@/components/sketches";
import { buttonVariants } from "@/components/ui/button";
import {
  isAdminBypassEnabled,
  isAdminPasswordRequired,
} from "@/lib/auth/admin";
import { getAppUser } from "@/lib/auth/session";
import { cn } from "@/lib/utils";

export default async function Home() {
  const user = await getAppUser();
  const adminEnabled = isAdminBypassEnabled();
  const adminPasswordRequired = isAdminPasswordRequired();

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center px-5 py-16 pb-[max(4rem,env(safe-area-inset-bottom))] sm:py-20">
      <SketchNotebook className="fx-in mb-8 h-24 w-36 text-foreground" />
      <h1 className="fx-in fx-in-delay-1 font-heading text-[2.35rem] leading-[1.05] tracking-tight sm:text-6xl">
        Z materiálu tahák.
      </h1>
      <p className="fx-in fx-in-delay-2 mt-5 max-w-sm text-[1.05rem] leading-7 text-muted-foreground">
        Nahraj slajdy, skripta nebo zápisky. Kvíz, tahák, a když to sedí i graf.
      </p>
      <p className="fx-in fx-in-delay-2 mt-3 text-sm text-muted-foreground">
        1 soubor a 1 sada zdarma. Pak{" "}
        <Link href="/cenik" className="underline-offset-4 hover:underline">
          Pro od 149 Kč
        </Link>
        .
      </p>
      <div className="fx-in fx-in-delay-3 mt-12 flex flex-col items-start gap-4">
        {user ? (
          <Link href="/dashboard" className={cn(buttonVariants({ size: "lg" }))}>
            Materiály
          </Link>
        ) : (
          <>
            {adminEnabled ? (
              <AdminSignIn passwordRequired={adminPasswordRequired} />
            ) : null}
            <Link
              href="/login"
              className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
            >
              Přihlásit e-mailem
            </Link>
          </>
        )}
      </div>
    </main>
  );
}
