export function normalizeMath(markdown: string) {
  const converted = markdown
    .replace(/\u2011/g, "-")
    .replace(/\\\(([\s\S]*?)\\\)/g, (_match, body: string) => `$${body}$`)
    .replace(/\\\[([\s\S]*?)\\\]/g, (_match, body: string) => `$$${body}$$`);

  if (/\$|```/.test(converted)) {
    return converted;
  }

  if (/\\[a-zA-Z]+/.test(converted) || /^\s*[yY]\s*=/.test(converted)) {
    return `$${converted}$`;
  }

  return converted;
}

export function headingId(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64);
}

export function cheatSheetHeadings(markdown: string) {
  return markdown
    .replaceAll("\\n", "\n")
    .split("\n")
    .flatMap((line) => {
      const match = /^(#{2,3})\s+(.+)$/.exec(line.trim());
      if (!match) {
        return [];
      }
      const title = match[2]?.trim() ?? "";
      const id = headingId(title);
      return title && id ? [{ title, id }] : [];
    });
}
