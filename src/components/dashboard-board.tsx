"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";

import {
  deleteStudyDocumentAction,
  moveStudyDocument,
  reorderStudyDocuments,
} from "@/app/dashboard/actions";
import { DragGhost, DragHandle } from "@/components/drag-handle";
import { PaywallDialog } from "@/components/paywall-dialog";
import { DocumentMove, FolderBar } from "@/components/folder-bar";
import { StudyDropzone } from "@/components/study-dropzone";
import { useArm } from "@/hooks/use-arm";
import { usePointerDrag } from "@/hooks/use-pointer-drag";
import {
  isPaywallError,
  uploadStudyFile,
} from "@/lib/documents/client-upload";
import { titleFromFileName } from "@/lib/documents/file-types";
import type { DashboardItem } from "@/lib/documents/repository";
import type { StudyFolder } from "@/lib/documents/local-store";
import {
  closestFromPoint,
  mergeVisibleOrder,
  placeByClientY,
  sameIds,
} from "@/lib/pointer-drop";
import { playSound } from "@/lib/sounds";
import { cn } from "@/lib/utils";

const itemId = (item: DashboardItem) => item.documentId;

type BoardRow = DashboardItem & {
  uploading?: boolean;
  entering?: boolean;
};

function isTempId(id: string) {
  return id.startsWith("upload:");
}

export function DashboardBoard({
  items,
  folders,
  activeId,
  canUpload,
  stripeReady,
}: {
  items: DashboardItem[];
  folders: StudyFolder[];
  activeId: string | null;
  canUpload: boolean;
  stripeReady: boolean;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<BoardRow[]>(items);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragPoint, setDragPoint] = useState<{ x: number; y: number } | null>(
    null,
  );
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const rowsRef = useRef<BoardRow[]>(items);
  const originRef = useRef<BoardRow[]>(items);
  const enteringRef = useRef(new Set<string>());

  useEffect(() => {
    setRows((current) => {
      const uploading = current.filter((row) => isTempId(row.documentId));
      const next: BoardRow[] = items.map((item) => ({
        ...item,
        entering: enteringRef.current.has(item.documentId),
      }));
      if (uploading.length === 0) {
        return next;
      }
      const known = new Set(next.map((item) => item.documentId));
      return [...uploading.filter((row) => !known.has(row.documentId)), ...next];
    });
    rowsRef.current = items;
  }, [items]);

  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);

  const visible = activeId
    ? rows.filter((item) => item.folderId === activeId)
    : rows;
  const draggingItem = draggingId
    ? rows.find((item) => item.documentId === draggingId)
    : null;

  function persistMove(documentId: string, folderId: string | null) {
    const current = originRef.current.find((item) => item.documentId === documentId);
    if ((current?.folderId ?? null) === folderId) {
      setRows(originRef.current);
      return;
    }
    setRows(
      originRef.current.map((item) =>
        item.documentId === documentId ? { ...item, folderId } : item,
      ),
    );
    playSound("drop");
    startTransition(async () => {
      await moveStudyDocument(documentId, folderId);
      router.refresh();
    });
  }

  function persistOrder(next: DashboardItem[]) {
    if (sameIds(next, originRef.current, itemId)) {
      setRows(originRef.current);
      return;
    }
    setRows(next);
    playSound("tick");
    startTransition(async () => {
      await reorderStudyDocuments(next.map((item) => item.documentId));
      router.refresh();
    });
  }

  function persistDelete(documentId: string) {
    const previous = originRef.current;
    setRows(previous.filter((item) => item.documentId !== documentId));
    playSound("tick");
    startTransition(async () => {
      const result = await deleteStudyDocumentAction(documentId);
      if (!result.ok) {
        playSound("wrong");
        setRows(previous);
        return;
      }
      router.refresh();
    });
  }

  async function uploadFiles(list: File[], folderId: string | null) {
    if (list.length === 0) {
      return { paywall: false as const };
    }
    if (!canUpload) {
      playSound("tick");
      setPaywallOpen(true);
      return { paywall: true as const };
    }

    playSound("drop");
    const placeholders: BoardRow[] = list.map((file) => ({
      documentId: `upload:${crypto.randomUUID()}`,
      title: titleFromFileName(file.name),
      createdAt: new Date().toISOString(),
      questionCount: null,
      folderId,
      uploading: true,
      entering: true,
    }));
    setRows((current) => [...placeholders, ...current]);

    try {
      for (let index = 0; index < list.length; index += 1) {
        const file = list[index];
        const placeholder = placeholders[index];
        if (!file || !placeholder) {
          continue;
        }
        const uploaded = await uploadStudyFile(file, folderId);
        enteringRef.current.add(uploaded.documentId);
        setRows((current) =>
          current.map((row) =>
            row.documentId === placeholder.documentId
              ? {
                  documentId: uploaded.documentId,
                  title: uploaded.title,
                  createdAt: row.createdAt,
                  questionCount: null,
                  folderId,
                  entering: true,
                }
              : row,
          ),
        );
        window.setTimeout(() => {
          enteringRef.current.delete(uploaded.documentId);
          setRows((current) =>
            current.map((row) =>
              row.documentId === uploaded.documentId
                ? { ...row, entering: false }
                : row,
            ),
          );
        }, 900);
      }
      playSound("success");
      router.refresh();
      return { paywall: false as const };
    } catch (error) {
      playSound("wrong");
      const leftover = new Set(placeholders.map((row) => row.documentId));
      setRows((current) =>
        current.filter((row) => !leftover.has(row.documentId)),
      );
      if (isPaywallError(error)) {
        setPaywallOpen(true);
        return { paywall: true as const };
      }
      throw error;
    }
  }

  function beginDrag(documentId: string) {
    originRef.current = rowsRef.current;
    setDraggingId(documentId);
    document.documentElement.dataset.examkitDrag = "document";
    playSound("tick");
  }

  function hoverDrag(documentId: string, x: number, y: number) {
    setDragPoint({ x, y });
    const trash = closestFromPoint(x, y, "[data-trash-drop]");
    if (trash) {
      trash.setAttribute("data-drop", "");
      document.querySelectorAll("[data-folder-id][data-drop], [data-document-id][data-drop]").forEach((node) => {
        if (node !== trash) {
          node.removeAttribute("data-drop");
        }
      });
      setRows(originRef.current);
      return;
    }

    const folder = closestFromPoint(x, y, "[data-folder-id]");
    if (folder) {
      document.querySelectorAll("[data-drop]").forEach((node) => {
        node.removeAttribute("data-drop");
      });
      folder.setAttribute("data-drop", "");
      setRows(originRef.current);
      return;
    }

    document.querySelectorAll("[data-drop]").forEach((node) => {
      node.removeAttribute("data-drop");
    });

    const shown = activeId
      ? originRef.current.filter((item) => item.folderId === activeId)
      : originRef.current;
    const nextVisible = placeByClientY(
      shown,
      itemId,
      documentId,
      y,
      (id) => `[data-document-id="${id}"]`,
    );
    const next = mergeVisibleOrder(originRef.current, nextVisible, itemId);
    setRows((current) => (sameIds(current, next, itemId) ? current : next));
  }

  function endDrag(documentId: string, x: number, y: number) {
    const trash = closestFromPoint(x, y, "[data-trash-drop]");
    const folder = closestFromPoint(x, y, "[data-folder-id]");
    const folderId = folder?.getAttribute("data-folder-id");
    document.querySelectorAll("[data-drop]").forEach((node) => {
      node.removeAttribute("data-drop");
    });
    setDraggingId(null);
    setDragPoint(null);
    delete document.documentElement.dataset.examkitDrag;

    if (trash) {
      persistDelete(documentId);
      return;
    }
    if (folder) {
      persistMove(documentId, folderId || null);
      return;
    }
    persistOrder(rowsRef.current);
  }

  function cancelDrag() {
    document.querySelectorAll("[data-drop]").forEach((node) => {
      node.removeAttribute("data-drop");
    });
    setRows(originRef.current);
    setDraggingId(null);
    setDragPoint(null);
    delete document.documentElement.dataset.examkitDrag;
  }

  return (
    <>
      <FolderBar
        folders={folders}
        activeId={activeId}
        dragging={Boolean(draggingId)}
        onDropFiles={(folderId, files) => uploadFiles(files, folderId)}
      />

      <StudyDropzone
        canUpload={canUpload}
        stripeReady={stripeReady}
        folderId={activeId}
        uploadFiles={(files) => uploadFiles(files, activeId)}
        onPaywall={() => setPaywallOpen(true)}
      />

      {visible.length > 0 ? (
        <ul
          className={cn(
            "divide-y divide-border",
            draggingId && "select-none",
          )}
        >
          {visible.map((item) => (
            <DocumentRow
              key={item.documentId}
              item={item}
              folders={folders}
              dragging={draggingId === item.documentId}
              disabled={pending || Boolean(item.uploading)}
              entering={Boolean(item.entering)}
              uploading={Boolean(item.uploading)}
              onDragStart={() => beginDrag(item.documentId)}
              onDragMove={(x, y) => hoverDrag(item.documentId, x, y)}
              onDragEnd={(x, y) => endDrag(item.documentId, x, y)}
              onDragCancel={cancelDrag}
              onDelete={() => {
                originRef.current = rowsRef.current;
                persistDelete(item.documentId);
              }}
            />
          ))}
        </ul>
      ) : items.length > 0 ? (
        <p className="text-sm text-muted-foreground">V téhle složce nic není.</p>
      ) : null}

      {draggingItem && dragPoint ? (
        <DragGhost x={dragPoint.x} y={dragPoint.y}>
          {draggingItem.title}
        </DragGhost>
      ) : null}

      <PaywallDialog
        open={paywallOpen}
        onOpenChange={setPaywallOpen}
        stripeReady={stripeReady}
      />
    </>
  );
}

function DocumentRow({
  item,
  folders,
  dragging,
  disabled,
  entering,
  uploading,
  onDragStart,
  onDragMove,
  onDragEnd,
  onDragCancel,
  onDelete,
}: {
  item: DashboardItem;
  folders: StudyFolder[];
  dragging: boolean;
  disabled: boolean;
  entering: boolean;
  uploading: boolean;
  onDragStart: () => void;
  onDragMove: (x: number, y: number) => void;
  onDragEnd: (x: number, y: number) => void;
  onDragCancel: () => void;
  onDelete: () => void;
}) {
  const { armed, arm, reset } = useArm();
  const handleDrag = usePointerDrag({ disabled, immediate: true });
  const rowDrag = usePointerDrag({ disabled, threshold: 6 });

  const move = {
    onStart: onDragStart,
    onMove: onDragMove,
    onEnd: onDragEnd,
    onCancel: onDragCancel,
  };

  const handleBind = handleDrag.bind<HTMLButtonElement>(move);
  const rowBind = rowDrag.bind<HTMLAnchorElement>(move);

  return (
    <li
      data-document-id={item.documentId}
      className={cn(
        "flex min-h-12 items-center justify-between gap-2 py-1.5 transition-[opacity,background-color] duration-200",
        dragging && "opacity-35",
        entering && "fx-drop-in fx-drop-flash",
        uploading && "opacity-70",
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-1">
        <DragHandle
          disabled={disabled}
          label="Přesunout materiál"
          onPointerDown={handleBind.onPointerDown}
          onPointerMove={handleBind.onPointerMove}
          onPointerUp={handleBind.onPointerUp}
          onPointerCancel={handleBind.onPointerCancel}
          onClickCapture={handleBind.onClickCapture}
        />
        <Link
          href={uploading ? "#" : `/kit/${item.documentId}`}
          draggable={false}
          aria-disabled={uploading}
          onPointerDown={rowBind.onPointerDown}
          onPointerMove={rowBind.onPointerMove}
          onPointerUp={rowBind.onPointerUp}
          onPointerCancel={rowBind.onPointerCancel}
          onClickCapture={(event) => {
            if (uploading) {
              event.preventDefault();
              return;
            }
            rowBind.onClickCapture(event);
          }}
          className="min-w-0 flex-1 py-2.5 font-medium transition-colors duration-200 hover:text-primary"
        >
          {item.title}
        </Link>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <DocumentMove
          documentId={item.documentId}
          folderId={item.folderId}
          folders={folders}
        />
        <button
          type="button"
          className={cn(
            "inline-flex h-10 items-center text-sm underline-offset-4",
            armed
              ? "text-destructive hover:underline"
              : "text-muted-foreground hover:text-destructive hover:underline",
          )}
          disabled={disabled}
          onClick={() => {
            if (!armed) {
              playSound("tick");
              arm();
              return;
            }
            reset();
            onDelete();
          }}
        >
          {armed ? "Opravdu smazat?" : "Smazat"}
        </button>
        <span className="text-sm text-muted-foreground">
          {uploading
            ? "nahrávám"
            : item.questionCount === null
              ? "čeká"
              : `${item.questionCount} otázek`}
        </span>
      </div>
    </li>
  );
}
