"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { Notice } from "@/components/notice";
import { PaywallDialog } from "@/components/paywall-dialog";
import { Button } from "@/components/ui/button";
import { playSound } from "@/lib/sounds";
import { cn } from "@/lib/utils";

const STEPS = ["Čtu materiál…", "Skládám otázky…", "Píšu tahák…"] as const;

export function GenerateKit({
  documentId,
  ready,
  stripeReady,
}: {
  documentId: string;
  ready: boolean;
  stripeReady: boolean;
}) {
  const router = useRouter();
  const started = useRef(false);
  const [step, setStep] = useState(0);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [networkBlocked, setNetworkBlocked] = useState(false);
  const [quotaBlocked, setQuotaBlocked] = useState(false);
  const [retryAfter, setRetryAfter] = useState<number | null>(null);

  async function generate() {
    if (!ready || pending) {
      return;
    }

    setPending(true);
    setError(null);
    setNetworkBlocked(false);
    setQuotaBlocked(false);
    setRetryAfter(null);
    setStep(0);

    const timer = window.setInterval(() => {
      setStep((current) => Math.min(current + 1, STEPS.length - 1));
    }, 2200);

    try {
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
        code?: string;
        retryAfter?: number;
      };

      if (!response.ok || !payload.ok) {
        if (payload.code === "quota" || response.status === 402) {
          setQuotaBlocked(true);
        }
        if (payload.code === "network_blocked" || response.status === 403) {
          setNetworkBlocked(true);
        }
        if (payload.code === "rate_limited" || response.status === 429) {
          setRetryAfter(
            typeof payload.retryAfter === "number" ? payload.retryAfter : 45,
          );
        }
        throw new Error(payload.error ?? "Generování selhalo.");
      }

      playSound("success");
      router.refresh();
    } catch (caught) {
      playSound("wrong");
      setError(
        caught instanceof Error ? caught.message : "Generování selhalo.",
      );
      setPending(false);
    } finally {
      window.clearInterval(timer);
    }
  }

  useEffect(() => {
    if (!ready || started.current) {
      return;
    }

    started.current = true;
    const timeout = window.setTimeout(() => {
      void generate();
    }, 0);

    return () => {
      window.clearTimeout(timeout);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, documentId]);

  useEffect(() => {
    if (retryAfter === null || retryAfter <= 0) {
      return;
    }

    const timeout = window.setTimeout(() => {
      if (retryAfter <= 1) {
        void generate();
        return;
      }

      setRetryAfter(retryAfter - 1);
    }, 1000);

    return () => {
      window.clearTimeout(timeout);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retryAfter]);

  useEffect(() => {
    if (!pending || step === 0) {
      return;
    }

    playSound("tick");
  }, [pending, step]);

  return (
    <div className="grid gap-4">
      {!ready ? (
        <Notice variant="network" title="Chybí klíč">
          Doplň GEMINI_API_KEY, CEREBRAS_API_KEY nebo GROQ_API_KEY do .env.local.
        </Notice>
      ) : null}

      {pending ? (
        <div className="grid gap-3">
          {STEPS.map((label, index) => (
            <p
              key={label}
              className={cn(
                "text-sm transition-opacity duration-300",
                index === step
                  ? "text-foreground"
                  : index < step
                    ? "text-muted-foreground"
                    : "text-muted-foreground/35",
              )}
            >
              {label}
            </p>
          ))}
          <div className="h-0.5 overflow-hidden rounded-full bg-border">
            <div className="fx-generate-bar h-0.5 bg-foreground" />
          </div>
        </div>
      ) : null}

      {networkBlocked ? (
        <Notice variant="network" title="Síť blokuje Groq">
          Často to dělá VPN. Vypni ji a zkus znovu — nebo doplň Gemini / Cerebras.
        </Notice>
      ) : null}

      {retryAfter !== null ? (
        <Notice title="Model je chvíli plný">
          Free limit tokenů. Zkusím to znovu za {retryAfter} s.
        </Notice>
      ) : null}

      {error && !networkBlocked && retryAfter === null ? (
        <p className="fx-in text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}

      {ready && !pending && !quotaBlocked ? (
        <Button
          type="button"
          className="w-fit"
          onClick={() => {
            playSound("tap");
            void generate();
          }}
        >
          {error ? "Znovu" : "Vygenerovat"}
        </Button>
      ) : null}

      <PaywallDialog
        open={quotaBlocked}
        onOpenChange={setQuotaBlocked}
        stripeReady={stripeReady}
        reason="generations"
      />
    </div>
  );
}
