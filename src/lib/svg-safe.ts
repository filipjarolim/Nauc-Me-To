const FORBIDDEN =
  /<script|<\/script|on[a-z]+\s*=|javascript:|data:|foreignObject|<iframe|<embed|<object|<link|<meta|<style|url\s*\(/i;

export function sanitizeStudySvg(raw: string) {
  const trimmed = raw.trim();

  if (!trimmed.startsWith("<svg")) {
    return null;
  }

  if (FORBIDDEN.test(trimmed)) {
    return null;
  }

  return trimmed;
}
