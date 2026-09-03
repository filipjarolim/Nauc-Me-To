import type { ReactNode } from "react";

import { signOut } from "@/app/auth/actions";
import { AppearanceSettings } from "@/components/appearance-settings";
import { BillingPortalButton } from "@/components/billing-portal-button";
import { CheckoutButtons } from "@/components/checkout-buttons";
import { ModelPicker } from "@/components/model-picker";
import { Button } from "@/components/ui/button";
import {
  getLlmPreference,
  listLlmChoices,
  llmChoiceId,
} from "@/lib/ai/preferences";
import { APP_NAME } from "@/lib/app";
import {
  formatDocumentUsage,
  formatGenerationUsage,
} from "@/lib/billing/usage";
import { getAppUser } from "@/lib/auth/session";
import { getBillingSnapshot } from "@/lib/stripe/billing";

export const metadata = {
  title: `Nastavení · ${APP_NAME}`,
};

type SettingsPageProps = {
  searchParams: Promise<{ checkout?: string }>;
};

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section className="grid gap-4 border-t border-border/70 pt-8 first:border-0 first:pt-0">
      <div>
        <h2 className="font-heading text-xl tracking-tight">{title}</h2>
        {description ? (
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right">{value}</span>
    </div>
  );
}

export default async function SettingsPage({ searchParams }: SettingsPageProps) {
  const user = await getAppUser();

  if (!user) {
    return null;
  }

  const { checkout } = await searchParams;
  const billing = await getBillingSnapshot(user);
  const choices = listLlmChoices();
  const preference = await getLlmPreference();
  const selectedId = preference
    ? llmChoiceId(preference.provider, preference.model)
    : (choices[0]?.id ?? null);

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-2 px-4 py-8 pb-[max(2.5rem,env(safe-area-inset-bottom))] sm:px-5 sm:py-10">
      <h1 className="fx-in font-heading text-3xl tracking-tight">Nastavení</h1>
      <p className="max-w-md text-muted-foreground">
        Účet, předplatné a který model skládá kvíz.
      </p>

      {checkout === "success" ? (
        <p className="mt-4 text-sm">Platba prošla.</p>
      ) : null}
      {checkout === "cancel" ? (
        <p className="mt-4 text-sm text-muted-foreground">Platba zrušena.</p>
      ) : null}

      <div className="mt-8 grid gap-2">
        <Section title="Účet">
          <div className="divide-y divide-border">
            <Row label="E-mail" value={user.email} />
            <Row label="Režim" value={user.isAdmin ? "Lokální admin" : "Účet"} />
          </div>
          <form action={signOut}>
            <Button type="submit" variant="outline" className="w-fit">
              Odhlásit se
            </Button>
          </form>
        </Section>

        <Section
          title="Předplatné"
          description="Sady se počítají z tarifu. Kartu a zrušení řeší Stripe Customer Portal."
        >
          <div className="divide-y divide-border">
            <Row label="Tarif" value={billing.planLabel} />
            <Row label="Sady" value={formatGenerationUsage(billing)} />
            <Row label="Dokumenty" value={formatDocumentUsage(billing)} />
            {billing.lastGeneration ? (
              <Row
                label="Poslední sada"
                value={`${new Intl.DateTimeFormat("cs-CZ", {
                  day: "numeric",
                  month: "long",
                  hour: "2-digit",
                  minute: "2-digit",
                }).format(new Date(billing.lastGeneration.createdAt))} · ${billing.lastGeneration.provider} · ${billing.lastGeneration.model}`}
              />
            ) : null}
            {billing.statusLabel ? (
              <Row label="Stav" value={billing.statusLabel} />
            ) : null}
            {billing.periodEndLabel ? (
              <Row
                label={billing.cancelAtPeriodEnd ? "Končí" : "Další platba"}
                value={billing.periodEndLabel}
              />
            ) : null}
          </div>

          {user.isAdmin && !billing.canManageBilling ? (
            <p className="text-sm text-muted-foreground">
              Admin nemá limit sad ani dokumentů. Počet se stejně eviduje.
            </p>
          ) : null}

          {billing.canManageBilling ? <BillingPortalButton /> : null}

          {!user.isAdmin && !billing.isSubscribed ? (
            <CheckoutButtons
              stripeReady={billing.stripeReady}
              signedIn
            />
          ) : null}
        </Section>

        <Section
          title="AI model"
          description="První volba při generování. Když model selže, zkusí se záloha."
        >
          {choices.length > 0 ? (
            <ModelPicker choices={choices} selectedId={selectedId} />
          ) : (
            <p className="text-sm text-muted-foreground">
              Žádný model není zapnutý. Doplň GEMINI_API_KEY, CEREBRAS_API_KEY
              nebo GROQ_API_KEY do .env.local.
            </p>
          )}
        </Section>

        <Section title="Vzhled">
          <AppearanceSettings />
        </Section>
      </div>
    </main>
  );
}
