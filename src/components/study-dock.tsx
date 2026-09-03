"use client";

import { useStudySession, type StudyPane } from "@/components/study-session";
import { PANE_LABEL } from "@/lib/study-layout";
import { cn } from "@/lib/utils";

export function StudyDock() {
  const session = useStudySession();
  if (!session.compact) {
    return null;
  }

  const items: StudyPane[] = [];
  if (session.hasKit) {
    items.push("quiz", "sheet", "cards");
    if (session.hasVisuals) {
      items.push("figures");
    }
  }
  if (session.available) {
    items.push("source");
  }
  if (session.hasNotes) {
    items.push("notes");
  }
  if (items.length < 2) {
    return null;
  }

  return (
    <nav
      aria-label="Studijní panely"
      className="study-dock md:hidden"
    >
      {items.map((pane) => {
        const current =
          session.overlay === pane || (!session.overlay && session.primary === pane);
        return (
          <button
            key={pane}
            type="button"
            aria-current={current ? "page" : undefined}
            onClick={() => session.setPrimary(pane)}
            className={cn(
              "min-h-11 min-w-0 flex-1 truncate px-1.5 text-sm transition-colors",
              current ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {PANE_LABEL[pane]}
          </button>
        );
      })}
    </nav>
  );
}
