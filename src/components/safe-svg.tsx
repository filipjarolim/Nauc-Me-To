import { sanitizeStudySvg } from "@/lib/svg-safe";

export function SafeSvg({ markup }: { markup: string }) {
  const safe = sanitizeStudySvg(markup);

  if (!safe) {
    return <pre className="study-code">{markup}</pre>;
  }

  return (
    <div className="study-figure" dangerouslySetInnerHTML={{ __html: safe }} />
  );
}
