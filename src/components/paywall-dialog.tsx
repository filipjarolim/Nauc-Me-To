"use client";

import { useState } from "react";

import { CheckoutButtons } from "@/components/checkout-buttons";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { APP_NAME_PRO } from "@/lib/app";

export function PaywallDialog({
  open,
  onOpenChange,
  stripeReady,
  signedIn = true,
  reason = "documents",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  stripeReady: boolean;
  signedIn?: boolean;
  reason?: "documents" | "generations";
}) {
  const [resetKey, setResetKey] = useState(0);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setResetKey((current) => current + 1);
        }
        onOpenChange(next);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{APP_NAME_PRO}</DialogTitle>
          <DialogDescription>
            {reason === "generations"
              ? "Free tarif má 1 sadu. Pro přidá měsíční limit sad podle tarifu."
              : "Jeden dokument a jedna sada zdarma. Pro odemkne další nahrávky a sady."}
          </DialogDescription>
        </DialogHeader>
        <CheckoutButtons
          key={resetKey}
          stripeReady={stripeReady}
          signedIn={signedIn}
        />
      </DialogContent>
    </Dialog>
  );
}
