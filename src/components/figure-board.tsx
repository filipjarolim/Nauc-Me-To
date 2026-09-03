"use client";

import { CircleLab } from "@/components/viz/circle-lab";
import { FunctionGraph } from "@/components/viz/function-graph";
import { MermaidBlock } from "@/components/mermaid-block";
import { SafeSvg } from "@/components/safe-svg";
import { StudyJumps } from "@/components/study-session";
import { TriangleLab } from "@/components/viz/triangle-lab";
import { visualAnchorId, visualSearchText, type StudyVisual } from "@/lib/visuals";

export function FigureBoard({
  visuals,
  markdown,
}: {
  visuals: StudyVisual[];
  markdown: string;
}) {
  if (visuals.length === 0) {
    return null;
  }

  return (
    <div className="grid gap-8 md:gap-12">
      {visuals.map((visual, index) => {
        const id = visualAnchorId(visual, index);
        const key = `${visual.type}-${index}`;
        const jumpQuery = visualSearchText(visual);

        return (
          <section key={key} id={id} className="scroll-mt-24 grid gap-4">
            {visual.type === "linear" ||
            visual.type === "quadratic" ||
            visual.type === "inverse" ||
            visual.type === "rational" ? (
              <FunctionGraph kind={visual.type} note={visual.note} />
            ) : visual.type === "circle" ? (
              <CircleLab note={visual.note} />
            ) : visual.type === "triangle" ? (
              <TriangleLab notes={visual.notes} />
            ) : visual.type === "mermaid" ? (
              <MermaidBlock chart={visual.code} />
            ) : (
              <SafeSvg markup={visual.markup} />
            )}
            <StudyJumps query={jumpQuery} markdown={markdown} />
          </section>
        );
      })}
    </div>
  );
}
