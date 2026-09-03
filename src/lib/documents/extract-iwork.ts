import { unzipSync, strFromU8 } from "fflate";

import { cleanExtractedText, extractPdfText } from "@/lib/ai/extract-pdf";
import {
  MAX_SOURCE_TEXT_CHARS,
  MIN_SOURCE_TEXT_CHARS,
} from "@/lib/documents/constants";

type ZipFiles = Record<string, Uint8Array>;

function decodeUtf8(bytes: Uint8Array) {
  return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
}

function unzipPackage(bytes: Uint8Array): ZipFiles {
  try {
    return unzipSync(bytes);
  } catch {
    throw new Error("Soubor Pages nejde otevřít.");
  }
}

function mergeZip(target: ZipFiles, extra: ZipFiles, prefix: string) {
  for (const [name, data] of Object.entries(extra)) {
    target[`${prefix}${name}`] = data;
  }
}

function expandNestedZips(files: ZipFiles) {
  for (const [name, data] of Object.entries(files)) {
    if (!/index\.zip$/i.test(name) && !/\.zip$/i.test(name)) {
      continue;
    }
    if (/preview\.pdf$/i.test(name)) {
      continue;
    }
    try {
      mergeZip(files, unzipSync(data), `${name.replace(/\.zip$/i, "")}/`);
    } catch {
      // Nested zip is optional — Preview.pdf / IWA may still be enough.
    }
  }
}

function findByPattern(files: ZipFiles, pattern: RegExp) {
  return Object.keys(files)
    .filter((name) => pattern.test(name))
    .sort((left, right) => left.localeCompare(right, "en"));
}

function readVarint(input: Uint8Array, offset: number): [number, number] | null {
  let result = 0;
  let shift = 0;
  let index = offset;

  while (index < input.length && shift <= 35) {
    const byte = input[index++];
    result |= (byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) {
      return [result >>> 0, index];
    }
    shift += 7;
  }

  return null;
}

function snappyUncompress(input: Uint8Array) {
  const header = readVarint(input, 0);
  if (!header) {
    return null;
  }

  const [uncompressedLength, start] = header;
  if (uncompressedLength <= 0 || uncompressedLength > 8 * 1024 * 1024) {
    return null;
  }

  const output = new Uint8Array(uncompressedLength);
  let ip = start;
  let op = 0;

  try {
    while (ip < input.length && op < uncompressedLength) {
      const tag = input[ip++];
      const type = tag & 3;

      if (type === 0) {
        let length = (tag >>> 2) + 1;
        if (length > 60) {
          const extra = length - 60;
          length = 1;
          for (let i = 0; i < extra; i += 1) {
            if (ip >= input.length) {
              return null;
            }
            length += input[ip++] << (8 * i);
          }
        }
        if (ip + length > input.length || op + length > uncompressedLength) {
          return null;
        }
        output.set(input.subarray(ip, ip + length), op);
        ip += length;
        op += length;
        continue;
      }

      let length = 0;
      let offset = 0;
      if (type === 1) {
        if (ip >= input.length) {
          return null;
        }
        length = ((tag >>> 2) & 7) + 4;
        offset = input[ip++] + ((tag >>> 5) << 8);
      } else if (type === 2) {
        if (ip + 1 >= input.length) {
          return null;
        }
        length = (tag >>> 2) + 1;
        offset = input[ip] | (input[ip + 1] << 8);
        ip += 2;
      } else {
        if (ip + 3 >= input.length) {
          return null;
        }
        length =
          (tag >>> 2) +
          1;
        offset =
          input[ip] |
          (input[ip + 1] << 8) |
          (input[ip + 2] << 16) |
          (input[ip + 3] << 24);
        ip += 4;
      }

      if (offset <= 0 || offset > op || op + length > uncompressedLength) {
        return null;
      }

      for (let i = 0; i < length; i += 1) {
        output[op] = output[op - offset];
        op += 1;
      }
    }
  } catch {
    return null;
  }

  return output.subarray(0, op);
}

function decompressIwa(bytes: Uint8Array) {
  const chunks: Uint8Array[] = [];
  let offset = 0;

  while (offset + 4 <= bytes.length) {
    const size =
      bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
    offset += 4;
    if (size <= 0 || offset + size > bytes.length) {
      break;
    }
    const compressed = bytes.subarray(offset, offset + size);
    offset += size;
    const plain = snappyUncompress(compressed);
    chunks.push(plain ?? compressed);
  }

  if (chunks.length === 0) {
    return bytes;
  }

  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const merged = new Uint8Array(total);
  let cursor = 0;
  for (const chunk of chunks) {
    merged.set(chunk, cursor);
    cursor += chunk.length;
  }
  return merged;
}

function extractPrintableRuns(bytes: Uint8Array) {
  const text = decodeUtf8(bytes).replaceAll("\u0000", " ");
  const matches = text.match(/[\p{L}\p{N}][\p{L}\p{N} .,;:()\-+/%€$°'"!?–—\n]{8,}/gu);
  if (!matches) {
    return "";
  }

  const kept: string[] = [];
  for (const raw of matches) {
    const value = raw.replace(/\s+/g, " ").trim();
    if (value.length < 12) {
      continue;
    }
    if (/^[0-9a-f-]{12,}$/i.test(value)) {
      continue;
    }
    const letters = (value.match(/\p{L}/gu) ?? []).length;
    if (letters < 8 || letters / value.length < 0.45) {
      continue;
    }
    kept.push(value);
  }

  return kept.join("\n");
}

function xmlToText(xml: string) {
  return cleanExtractedText(
    xml
      .replace(/<sf:p\b[^>]*>/gi, "\n")
      .replace(/<sf:text\b[^>]*>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">"),
  );
}

export async function extractIWorkText(bytes: Uint8Array) {
  const files = unzipPackage(bytes);
  expandNestedZips(files);

  const previewName = findByPattern(files, /preview\.pdf$/i)[0];
  if (previewName) {
    const preview = await extractPdfText(files[previewName]);
    if (preview.text.length >= MIN_SOURCE_TEXT_CHARS) {
      return preview;
    }
  }

  const xmlName = findByPattern(files, /index\.xml$/i)[0];
  if (xmlName) {
    const text = xmlToText(strFromU8(files[xmlName])).slice(
      0,
      MAX_SOURCE_TEXT_CHARS,
    );
    if (text.length >= MIN_SOURCE_TEXT_CHARS) {
      return { text, pageCount: 1 };
    }
  }

  const iwaNames = findByPattern(files, /\.iwa$/i);
  const runs: string[] = [];
  for (const name of iwaNames) {
    const extracted = extractPrintableRuns(decompressIwa(files[name]));
    if (extracted) {
      runs.push(extracted);
    }
  }

  const text = cleanExtractedText(runs.join("\n\n")).slice(
    0,
    MAX_SOURCE_TEXT_CHARS,
  );
  return { text, pageCount: 1 };
}
