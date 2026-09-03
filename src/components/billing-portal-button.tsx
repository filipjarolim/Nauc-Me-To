"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { playSound } from "@/lib/sounds";

export function BillingPortalButton() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function openPortal() {
    setPending(true);
    setError(null);
    playSound("tap");

    try {
      const response = await fetch("/api/stripe/portal", { method: "POST" });
      const payload = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !payload.url) {
        throw new Error(payload.error ?? "Customer Portal nejde otevřít.");
      }
      window.location.assign(payload.url);
    } catch (caught) {
      playSound("wrong");
      setError(
        caught instanceof Error ? caught.message : "Portal selhal.",
      );
      setPending(false);
    }
  }

  return (
    <div className="grid gap-2">
      <Button
        type="button"
        variant="outline"
        className="w-fit"
        disabled={pending}
        onClick={() => void openPortal()}
      >
        {pending ? "Otevírám…" : "Spravovat platby"}
      </Button>
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
