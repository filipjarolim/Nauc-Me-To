import { CheckoutButtons } from "@/components/checkout-buttons";
import { APP_NAME } from "@/lib/app";
import { getAppUser } from "@/lib/auth/session";
import { isStripeConfigured } from "@/lib/stripe/config";

export const metadata = {
  title: `Ceník · ${APP_NAME}`,
  description: "Jeden dokument a jedna sada zdarma, pak Pro s měsíčním limitem sad.",
};

export default async function PricingPage() {
  const user = await getAppUser();

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-8 pb-[max(2.5rem,env(safe-area-inset-bottom))] sm:px-5 sm:py-10">
      <h1 className="font-heading text-3xl tracking-tight">Ceník</h1>
      <p className="mt-3 max-w-md text-muted-foreground">
        První dokument a jedna sada jsou zdarma. Pro přidá další nahrávky a
        měsíční limit sad: 40 u měsíce, 80 u semestru.
      </p>
      <div className="mt-10">
        <CheckoutButtons
          stripeReady={isStripeConfigured()}
          signedIn={Boolean(user)}
        />
      </div>
    </main>
  );
}
