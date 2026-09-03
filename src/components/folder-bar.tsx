"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type DragEvent } from "react";

import {
  createStudyFolder,
  deleteStudyFolder,
  moveStudyDocument,
} from "@/app/dashboard/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { StudyFolder } from "@/lib/documents/local-store";
import { playSound } from "@/lib/sounds";
import { cn } from "@/lib/utils";
import { filesFromDataTransfer } from "@/lib/documents/client-upload";

export function FolderBar({
  folders,
  activeId,
  dragging = false,
  onDropFiles,
}: {
  folders: StudyFolder[];
  activeId: string | null;
  dragging?: boolean;
  onDropFiles?: (
    folderId: string | null,
    files: File[],
  ) => Promise<{ paywall: boolean } | void>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function go(folderId: string | null) {
    playSound("tap");
    router.push(folderId ? `/dashboard?slozka=${folderId}` : "/dashboard");
  }

  return (
    <div className="grid gap-3">
      <div className="flex flex-nowrap items-center gap-x-4 gap-y-2 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:flex-wrap">
        <FolderChip
          label="Vše"
          folderId=""
          active={activeId === null}
          lift={dragging}
          onClick={() => go(null)}
          onDropFiles={onDropFiles}
        />
        {folders.map((folder) => (
          <FolderChip
            key={folder.id}
            label={folder.name}
            folderId={folder.id}
            active={activeId === folder.id}
            lift={dragging}
            onClick={() => go(folder.id)}
            onDropFiles={onDropFiles}
          />
        ))}
        <button
          type="button"
          className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          onClick={() => {
            playSound("tap");
            setOpen(true);
          }}
        >
          Nová složka
        </button>
        {activeId ? (
          <button
            type="button"
            className="text-sm text-muted-foreground underline-offset-4 hover:text-destructive hover:underline"
            disabled={pending}
            onClick={() => {
              playSound("tick");
              startTransition(async () => {
                await deleteStudyFolder(activeId);
                router.push("/dashboard");
                router.refresh();
              });
            }}
          >
            Smazat složku
          </button>
        ) : null}
        {dragging ? (
          <button
            type="button"
            data-trash-drop=""
            className="min-h-11 shrink-0 rounded-md px-3 text-sm text-muted-foreground underline-offset-4 data-[drop]:bg-destructive/10 data-[drop]:text-destructive data-[drop]:underline"
          >
            Odstranit
          </button>
        ) : null}
      </div>

      {open ? (
        <form
          className="flex max-w-sm items-center gap-2"
          action={async (formData) => {
            const result = await createStudyFolder(formData);
            if (!result.ok) {
              playSound("wrong");
              setError(result.message);
              return;
            }
            playSound("success");
            setError(null);
            setOpen(false);
            router.push(`/dashboard?slozka=${result.folderId}`);
            router.refresh();
          }}
        >
          <Input
            name="name"
            placeholder="Název složky"
            maxLength={48}
            required
            autoFocus
          />
          <Button type="submit">
            Přidat
          </Button>
        </form>
      ) : null}

      {error ? (
        <p className="text-sm text-destructive" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function FolderChip({
  label,
  folderId,
  active,
  lift = false,
  onClick,
  onDropFiles,
}: {
  label: string;
  folderId: string;
  active: boolean;
  lift?: boolean;
  onClick: () => void;
  onDropFiles?: (
    folderId: string | null,
    files: File[],
  ) => Promise<{ paywall: boolean } | void>;
}) {
  const [fileOver, setFileOver] = useState(false);

  function allowFileDrop(event: DragEvent<HTMLButtonElement>) {
    if ([...event.dataTransfer.types].includes("Files")) {
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
      return true;
    }
    return false;
  }

  return (
    <button
      type="button"
      data-folder-id={folderId}
      onClick={onClick}
      onDragEnter={(event) => {
        if (allowFileDrop(event)) {
          setFileOver(true);
        }
      }}
      onDragOver={(event) => {
        if (allowFileDrop(event)) {
          setFileOver(true);
        }
      }}
      onDragLeave={() => setFileOver(false)}
      onDrop={(event) => {
        if (!allowFileDrop(event)) {
          return;
        }
        event.preventDefault();
        setFileOver(false);
        const files = filesFromDataTransfer(event.dataTransfer);
        if (files.length === 0) {
          return;
        }
        void onDropFiles?.(folderId || null, files);
      }}
      className={cn(
        "min-h-11 shrink-0 rounded-md px-2.5 text-sm underline-offset-4 transition-[color,background-color,box-shadow] duration-200",
        active
          ? "text-foreground"
          : "text-muted-foreground hover:text-foreground hover:underline",
        lift && "bg-muted/70",
        fileOver && "text-foreground underline",
        "data-[drop]:bg-foreground/10 data-[drop]:text-foreground data-[drop]:underline",
      )}
    >
      {label}
    </button>
  );
}

export function DocumentMove({
  documentId,
  folderId,
  folders,
}: {
  documentId: string;
  folderId: string | null;
  folders: StudyFolder[];
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  if (folders.length === 0) {
    return null;
  }

  return (
    <select
      aria-label="Složka"
      disabled={pending}
      value={folderId ?? ""}
      className="h-10 max-w-[9rem] truncate bg-transparent text-sm text-muted-foreground outline-none"
      onChange={(event) => {
        const value = event.target.value || null;
        playSound("tap");
        startTransition(async () => {
          await moveStudyDocument(documentId, value);
          router.refresh();
        });
      }}
    >
      <option value="">Bez složky</option>
      {folders.map((folder) => (
        <option key={folder.id} value={folder.id}>
          {folder.name}
        </option>
      ))}
    </select>
  );
}
