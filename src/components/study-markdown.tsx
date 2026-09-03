"use client";

import { useEffect, useMemo, useState } from "react";
import type { Components } from "react-markdown";
import Markdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import "katex/dist/katex.min.css";

import { MermaidBlock } from "@/components/mermaid-block";
import { SafeSvg } from "@/components/safe-svg";
import { headingId, normalizeMath } from "@/lib/math-markdown";
import { cn } from "@/lib/utils";

function languageOf(className?: string) {
  return /language-([a-z0-9+_-]+)/i.exec(className ?? "")?.[1]?.toLowerCase();
}

function textOf(node: unknown): string {
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(textOf).join("");
  }
  if (node && typeof node === "object" && "props" in node) {
    return textOf((node as { props?: { children?: unknown } }).props?.children);
  }
  return "";
}

function compactSource(markdown: string) {
  return normalizeMath(markdown);
}

function markdownComponents(inline: boolean): Components {
  return {
    pre({ children }) {
      return <>{children}</>;
    },
    p({ children }) {
      return inline ? <>{children}</> : <p>{children}</p>;
    },
    h1({ children }) {
      return inline ? <>{children}</> : <h1>{children}</h1>;
    },
    h2({ children }) {
      const id = headingId(textOf(children));
      return inline ? (
        <>{children}</>
      ) : (
        <h2 id={id || undefined}>{children}</h2>
      );
    },
    h3({ children }) {
      const id = headingId(textOf(children));
      return inline ? (
        <>{children}</>
      ) : (
        <h3 id={id || undefined}>{children}</h3>
      );
    },
    h4({ children }) {
      return inline ? <>{children}</> : <h4>{children}</h4>;
    },
    ul({ children }) {
      return inline ? <>{children}</> : <ul>{children}</ul>;
    },
    ol({ children }) {
      return inline ? <>{children}</> : <ol>{children}</ol>;
    },
    li({ children }) {
      return inline ? <>{children} </> : <li>{children}</li>;
    },
    blockquote({ children }) {
      return inline ? <>{children}</> : <blockquote>{children}</blockquote>;
    },
    hr() {
      return inline ? null : <hr />;
    },
    table({ children }) {
      return inline ? <>{children}</> : <table>{children}</table>;
    },
    thead({ children }) {
      return inline ? <>{children}</> : <thead>{children}</thead>;
    },
    tbody({ children }) {
      return inline ? <>{children}</> : <tbody>{children}</tbody>;
    },
    tr({ children }) {
      return inline ? <>{children}</> : <tr>{children}</tr>;
    },
    th({ children }) {
      return inline ? <>{children} </> : <th>{children}</th>;
    },
    td({ children }) {
      return inline ? <>{children} </> : <td>{children}</td>;
    },
    code({ className, children }) {
      const text = String(children).replace(/\n$/, "");
      const language = languageOf(className);

      if (!inline && language === "mermaid") {
        return <MermaidBlock chart={text} />;
      }

      if (!inline && language === "svg") {
        return <SafeSvg markup={text} />;
      }

      if (language || text.includes("\n")) {
        return <code className="study-code">{text}</code>;
      }

      return <code>{children}</code>;
    },
  };
}

export function StudyMarkdown({
  children,
  className,
}: {
  children: string;
  className?: string;
}) {
  const [ready, setReady] = useState(false);
  const inline = Boolean(className?.includes("study-md-compact"));
  const components = useMemo(() => markdownComponents(inline), [inline]);

  useEffect(() => {
    setReady(true);
  }, []);

  const source = inline ? compactSource(children) : normalizeMath(children);
  const Tag = inline ? "span" : "div";

  return (
    <Tag className={cn("study-md", className)}>
      <Markdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={ready ? [rehypeKatex] : []}
        components={components}
      >
        {source}
      </Markdown>
    </Tag>
  );
}

/** Inline LaTeX + markdown for excerpts, flashcards, quiz options, etc. */
export function StudyInline({
  children,
  className,
}: {
  children: string;
  className?: string;
}) {
  return (
    <StudyMarkdown className={cn("study-md-compact", className)}>
      {children}
    </StudyMarkdown>
  );
}
