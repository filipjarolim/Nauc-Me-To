"use client";

import { useState } from "react";

import {
  filesFromDataTransfer,
  isPaywallError,
} from "@/lib/documents/client-upload";
import { STUDY_FILE_ACCEPT } from "@/lib/documents/file-types";
import { playSound } from "@/lib/sounds";
import { cn } from "@/lib/utils";

export function StudyDropzone({
  canUpload,
  uploadFiles,
  onPaywall,
}: {
  canUpload: boolean;
  stripeReady?: boolean;
  folderId?: string | null;
  uploadFiles: (files: File[]) => Promise<{ paywall: boolean } | void>;
  onPaywall?: () => void;
}) {
  const [dragOver, setDragOver] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function openPaywall() {
    onPaywall?.();
  }

  async function handleFiles(list: FileList | File[] | undefined) {
    const files = list ? [...list].filter((file) => file.size > 0) : [];
    if (files.length === 0 || pending) {
      return;
    }

    if (!canUpload) {
      playSound("tick");
      openPaywall();
      return;
    }

    setError(null);
    setPending(true);

    try {
      const result = await uploadFiles(files);
      if (result?.paywall) {
        openPaywall();
      }
    } catch (caught) {
      if (isPaywallError(caught)) {
        openPaywall();
      } else {
        setError(caught instanceof Error ? caught.message : "Nahrávání selhalo.");
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="grid gap-2">
      <label
        className={cn(
          "group relative flex min-h-16 cursor-pointer items-center justify-between gap-4 rounded-md border border-dashed px-4 py-3.5 transition-[border-color,background-color] duration-200",
          canUpload ? "border-border/80 hover:border-foreground/40" : "cursor-not-allowed opacity-60",
          dragOver && canUpload && "border-foreground bg-foreground/[0.03]",
          pending && "pointer-events-none",
        )}
        onDragEnter={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (!canUpload) {
            return;
          }
          if (!dragOver) {
            playSound("tick");
          }
          setDragOver(true);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (canUpload) {
            event.dataTransfer.dropEffect = "copy";
            setDragOver(true);
          }
        }}
        onDragLeave={(event) => {
          event.preventDefault();
          if (event.currentTarget.contains(event.relatedTarget as Node)) {
            return;
          }
          setDragOver(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setDragOver(false);
          void handleFiles(filesFromDataTransfer(event.dataTransfer));
        }}
      >
        <div className="min-w-0">
          <p className="text-sm">
            {pending
              ? "Nahrávám…"
              : !canUpload
                ? "Limit dokumentů vyčerpán"
                : dragOver
                  ? "Pusť sem"
                  : "Přetáhni soubor nebo klikni"}
          </p>
          <p className="mt-0.5 truncate text-sm text-muted-foreground">
            {!canUpload
              ? "Free tarif má 1 dokument."
              : "PDF, slajdy, text · max 25 MB"}
          </p>
        </div>
        {pending ? (
          <div className="h-px w-16 overflow-hidden rounded-full bg-border">
            <div className="fx-generate-bar h-px bg-foreground" />
          </div>
        ) : (
          <span className="shrink-0 text-sm text-muted-foreground group-hover:text-foreground">
            Vybrat
          </span>
        )}
        <input
          type="file"
          accept={STUDY_FILE_ACCEPT}
          multiple
          className="sr-only"
          disabled={pending || !canUpload}
          onChange={(event) => {
            const files = event.target.files;
            event.target.value = "";
            void handleFiles(files ?? undefined);
          }}
        />
      </label>

      {error ? (
        <p className="fx-in text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
