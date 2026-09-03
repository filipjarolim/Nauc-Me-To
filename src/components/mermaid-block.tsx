"use client";

import { useEffect, useId, useState } from "react";
import { useTheme } from "next-themes";

function mermaidTheme() {
  const styles = getComputedStyle(document.documentElement);
  const ink = styles.getPropertyValue("--foreground").trim() || "#222";
  const paper = styles.getPropertyValue("--card").trim() || "#fff";
  const line = styles.getPropertyValue("--border").trim() || "#ccc";
  const muted = styles.getPropertyValue("--muted").trim() || paper;

  return {
    background: "transparent",
    fontFamily: "inherit",
    primaryColor: muted,
    primaryTextColor: ink,
    primaryBorderColor: line,
    secondaryColor: paper,
    tertiaryColor: muted,
    lineColor: ink,
    textColor: ink,
    nodeTextColor: ink,
    mainBkg: muted,
    clusterBkg: paper,
    clusterBorder: line,
    titleColor: ink,
    edgeLabelBackground: paper,
  };
}

export function MermaidBlock({ chart }: { chart: string }) {
  const reactId = useId().replace(/:/g, "");
  const { resolvedTheme } = useTheme();
  const [svg, setSvg] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function renderChart() {
      setFailed(false);
      setSvg(null);

      const mermaid = (await import("mermaid")).default;
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        theme: "base",
        fontFamily: "inherit",
        themeVariables: mermaidTheme(),
      });

      try {
        const { svg: nextSvg } = await mermaid.render(
          `diagram-${reactId}`,
          chart,
        );
        if (!cancelled) {
          setSvg(nextSvg);
        }
      } catch {
        if (!cancelled) {
          setFailed(true);
        }
      }
    }

    void renderChart();

    return () => {
      cancelled = true;
    };
  }, [chart, reactId, resolvedTheme]);

  if (failed) {
    return <pre className="study-code">{chart}</pre>;
  }

  if (!svg) {
    return <div className="min-h-24" aria-hidden />;
  }

  return (
    <div className="study-figure" dangerouslySetInnerHTML={{ __html: svg }} />
  );
}
