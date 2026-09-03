"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";

import { Button } from "@/components/ui/button";
import {
  isSoundEnabled,
  playSound,
  setSoundEnabled,
  subscribeSoundEnabled,
} from "@/lib/sounds";
import { cn } from "@/lib/utils";

const THEMES = [
  { id: "system", label: "Systém" },
  { id: "light", label: "Světlý" },
  { id: "dark", label: "Tmavý" },
] as const;

export function AppearanceSettings() {
  const { theme, setTheme } = useTheme();
  const [soundOn, setSoundOn] = useState(true);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(true);
    setSoundOn(isSoundEnabled());
    return subscribeSoundEnabled(() => {
      setSoundOn(isSoundEnabled());
    });
  }, []);

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <p className="text-sm text-muted-foreground">Vzhled</p>
        <div className="flex flex-wrap gap-2">
          {THEMES.map((item) => (
            <Button
              key={item.id}
              type="button"
              variant="outline"
              className={cn(
                ready && theme === item.id && "border-foreground/40",
              )}
              onClick={() => {
                playSound("tap");
                setTheme(item.id);
              }}
            >
              {item.label}
            </Button>
          ))}
        </div>
      </div>

      <div className="grid gap-2">
        <p className="text-sm text-muted-foreground">Zvuk</p>
        <Button
          type="button"
          variant="outline"
          className="w-fit"
          onClick={() => {
            const next = !soundOn;
            setSoundEnabled(next);
            setSoundOn(next);
            if (next) {
              playSound("tap");
            }
          }}
        >
          {soundOn ? "Zvuky zapnuté" : "Zvuky vypnuté"}
        </Button>
      </div>
    </div>
  );
}
