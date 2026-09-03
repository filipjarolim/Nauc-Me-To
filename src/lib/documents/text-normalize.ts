/** 1:1 fixes for broken glyphs in PDF / OCR text layers (safe for offsets). */
export function normalizePdfArtifacts(text: string) {
  return text
    .replace(/\u000f/g, "ε")
    .replace(/\u00ad/g, "")
    .replace(/\u2011/g, "-");
}
