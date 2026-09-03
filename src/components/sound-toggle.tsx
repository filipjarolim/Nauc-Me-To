"use client";

import { Volume2, VolumeX } from "lucide-react";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  isSoundEnabled,
  playSound,
  setSoundEnabled,
  subscribeSoundEnabled,
} from "@/lib/sounds";

export function SoundToggle() {
  const [enabled, setEnabled] = useState(true);

  useEffect(() => {
    setEnabled(isSoundEnabled());
    return subscribeSoundEnabled(() => {
      setEnabled(isSoundEnabled());
    });
  }, []);

  return (
    <Button
      variant="ghost"
      size="icon"
      className="size-10"
      aria-label={enabled ? "Vypnout zvuk" : "Zapnout zvuk"}
      aria-pressed={enabled}
      onClick={() => {
        const next = !enabled;
        setSoundEnabled(next);
        setEnabled(next);
        if (next) {
          playSound("tap");
        }
      }}
    >
      {enabled ? <Volume2 /> : <VolumeX />}
    </Button>
  );
}
