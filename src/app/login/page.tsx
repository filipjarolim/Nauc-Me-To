import { Suspense } from "react";

import { LoginForm } from "@/app/login/login-form";
import { AdminSignIn } from "@/components/admin-sign-in";
import {
  isAdminBypassEnabled,
  isAdminPasswordRequired,
} from "@/lib/auth/admin";

export default function LoginPage() {
  const adminEnabled = isAdminBypassEnabled();
  const adminPasswordRequired = isAdminPasswordRequired();

  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-5 py-16 pb-[max(4rem,env(safe-area-inset-bottom))]">
      <h1 className="fx-in font-heading text-3xl tracking-tight">Přihlášení</h1>
      <div className="mt-8 grid gap-6">
        {adminEnabled ? (
          <AdminSignIn passwordRequired={adminPasswordRequired} />
        ) : null}
        {adminEnabled ? (
          <p className="text-center text-xs text-muted-foreground">nebo</p>
        ) : null}
        <Suspense>
          <LoginForm />
        </Suspense>
      </div>
    </main>
  );
}
