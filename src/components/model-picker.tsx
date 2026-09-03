"use client";

import { useState, useTransition } from "react";

import { saveLlmPreference } from "@/app/nastaveni/actions";
import type { LlmChoice } from "@/lib/ai/preferences";
import { playSound } from "@/lib/sounds";
import { cn } from "@/lib/utils";

export function ModelPicker({
  choices,
  selectedId,
}: {
  choices: LlmChoice[];
  selectedId: string | null;
}) {
  const [pending, startTransition] = useTransition();
  const [current, setCurrent] = useState(selectedId);
  const [error, setError] = useState<string | null>(null);

  function select(choice: LlmChoice) {
    if (choice.id === current || pending) {
      return;
    }

    const previous = current;
    setCurrent(choice.id);
    setError(null);
    playSound("tap");

    startTransition(async () => {
      try {
        await saveLlmPreference(choice.id);
        playSound("tick");
      } catch (caught) {
        setCurrent(previous);
        playSound("wrong");
        setError(
          caught instanceof Error ? caught.message : "Model se nepodařilo uložit.",
        );
      }
    });
  }

  return (
    <div className="grid gap-2">
      {choices.map((choice) => {
        const active = choice.id === current;
        return (
          <button
            key={choice.id}
            type="button"
            disabled={pending}
            onClick={() => select(choice)}
            className={cn(
              "rounded-md border px-4 py-3 text-left transition-[border-color,background-color] duration-200 hover:border-foreground/35",
              active
                ? "border-foreground/30 bg-card"
                : "border-border bg-transparent",
            )}
          >
            <p className="text-sm">
              {choice.providerLabel}
              <span className="text-muted-foreground"> · {choice.label}</span>
            </p>
            <p className="mt-1 text-sm text-muted-foreground">{choice.hint}</p>
          </button>
        );
      })}
      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
