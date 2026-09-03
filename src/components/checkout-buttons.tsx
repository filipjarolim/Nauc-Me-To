"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { PLANS, type CheckoutPlan } from "@/lib/stripe/config";
import { playSound } from "@/lib/sounds";
import { cn } from "@/lib/utils";

export function CheckoutButtons({
  stripeReady,
  signedIn,
}: {
  stripeReady: boolean;
  signedIn: boolean;
}) {
  const router = useRouter();
  const [pending, setPending] = useState<CheckoutPlan | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function startCheckout(plan: CheckoutPlan) {
    if (!signedIn) {
      router.push("/login?next=/cenik");
      return;
    }

    if (!stripeReady) {
      setError("Platba se zapne po doplnění Stripe klíčů.");
      return;
    }

    setPending(plan);
    setError(null);
    playSound("tap");

    try {
      const response = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan }),
      });
      const payload = (await response.json()) as {
        url?: string;
        error?: string;
      };

      if (!response.ok || !payload.url) {
        throw new Error(payload.error ?? "Checkout se nepodařilo spustit.");
      }

      playSound("success");
      window.location.assign(payload.url);
    } catch (caught) {
      playSound("wrong");
      setError(caught instanceof Error ? caught.message : "Checkout selhal.");
      setPending(null);
    }
  }

  return (
    <div className="grid gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {(Object.values(PLANS) as Array<(typeof PLANS)[CheckoutPlan]>).map(
          (plan) => (
            <button
              key={plan.id}
              type="button"
              disabled={pending !== null}
              onClick={() => void startCheckout(plan.id)}
              className={cn(
                "rounded-md border px-4 py-4 text-left transition-[border-color,transform,background-color] duration-200 hover:border-foreground/35 active:scale-[0.99]",
                plan.id === "semester"
                  ? "border-foreground/30 bg-card"
                  : "border-border bg-transparent",
              )}
            >
              <p className="font-heading text-xl tracking-tight">{plan.name}</p>
              <p className="mt-2 text-lg">{plan.price}</p>
              <p className="mt-1 text-sm text-muted-foreground">{plan.period}</p>
              <p className="mt-2 text-sm text-muted-foreground">{plan.perk}</p>
            </button>
          ),
        )}
      </div>
      <Button
        type="button"
        size="lg"
        className="w-fit"
        disabled={pending !== null}
        onClick={() => void startCheckout("semester")}
      >
        {pending ? "…" : "Odemknout Pro"}
      </Button>
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
