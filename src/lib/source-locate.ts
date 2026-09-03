import { normalizePdfArtifacts } from "@/lib/documents/text-normalize";

export type SourcePage = {
  page: number;
  text: string;
};

export type SourceMatch = {
  page: number;
  before: string;
  match: string;
  after: string;
  start: number;
  end: number;
  core: string;
  coreStart: number;
  coreEnd: number;
  occurrence: number;
  score: number;
};

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function foldForSearch(text: string) {
  const folded: string[] = [];
  const map: number[] = [];

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index] ?? "";

    if (/\p{M}/u.test(char) || /[\u00a8\u00b4\u00b8\u02c6-\u02dd]/u.test(char)) {
      continue;
    }

    if (char === "-" || char === "\u00ad") {
      let look = index + 1;
      while (look < text.length && /\s/.test(text[look] ?? "")) {
        look += 1;
      }
      const next = text[look] ?? "";
      if (/\p{L}/u.test(next)) {
        continue;
      }
    }

    if (char === "\u000f" || char === "\u03b5" || char === "\u03f5" || char === "\u025b") {
      folded.push("e");
      map.push(index);
      continue;
    }

    if (char === "\u2212" || char === "\u2013" || char === "\u2014") {
      folded.push("-");
      map.push(index);
      continue;
    }

    if (/\s/u.test(char) || /[^\p{L}\p{N}]/u.test(char)) {
      if (folded.at(-1) !== " ") {
        folded.push(" ");
        map.push(index);
      }
      continue;
    }

    const base = char.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();
    for (const piece of base) {
      folded.push(piece);
      map.push(index);
    }
  }

  while (folded[0] === " ") {
    folded.shift();
    map.shift();
  }
  while (folded.at(-1) === " ") {
    folded.pop();
    map.pop();
  }

  return { folded: folded.join(""), map };
}

const STOPWORDS = new Set([
  "kde",
  "kdy",
  "jak",
  "jaka",
  "jake",
  "jako",
  "jsou",
  "nebo",
  "ale",
  "tedy",
  "tak",
  "takze",
  "proto",
  "protoze",
  "jen",
  "uz",
  "tato",
  "toto",
  "tento",
  "aby",
  "nez",
  "pro",
  "pri",
  "bez",
  "nad",
  "pod",
  "mezi",
  "pred",
  "pres",
  "jeho",
  "jeji",
  "jejich",
  "lze",
  "mit",
  "byt",
  "maji",
  "ktera",
  "ktery",
  "ktere",
  "kterou",
  "nasledujicich",
  "nasledujici",
  "nasledujiciho",
  "tvrzeni",
  "plati",
  "moznosti",
  "ostatni",
  "spravne",
  "nespravne",
  "odpovidalo",
  "predstavuji",
  "libovolneho",
  "libovolne",
  "nize",
  "vyse",
  "take",
  "takez",
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "from",
  "are",
  "was",
]);

const SHORT_STOP = new Set([
  "na",
  "do",
  "od",
  "za",
  "po",
  "ke",
  "ve",
  "se",
  "ze",
  "ku",
  "je",
  "to",
  "ta",
  "ty",
  "si",
  "mi",
  "ti",
  "by",
  "az",
  "uz",
  "co",
  "ne",
]);

export function queryWords(query: string) {
  return foldForSearch(
    query.replace(/\$[^$]*\$/g, " ").replace(/\\[a-zA-Z]+/g, " "),
  )
    .folded.split(" ")
    .filter((word) => word.length > 2 || (word.length === 2 && !SHORT_STOP.has(word)));
}

const GENERIC_WORDS = new Set([
  "funkce",
  "funkci",
  "obsah",
  "uhly",
  "strana",
  "strany",
  "vzorec",
  "hodnota",
  "hodnotu",
  "bod",
  "body",
  "osa",
  "osy",
  "graf",
  "grafem",
  "tvar",
  "tvaru",
  "fce",
]);

export function contentWords(query: string) {
  return queryWords(query).filter(
    (word) => !STOPWORDS.has(word) && !GENERIC_WORDS.has(word),
  );
}

export function queryNeedles(query: string, extra?: string | null) {
  const needles: string[] = [];

  function add(value: string) {
    const next = value.trim();
    if (next.length >= 3 && !needles.includes(next)) {
      needles.push(next);
    }
  }

  add(extra ?? "");
  add(query);

  return needles;
}

export function formulaSnippetsFromQuery(query: string) {
  const snippets: string[] = [];
  const stripped = plainMath(query);

  function carriesMath(value: string) {
    return /[+*/^=<>≤≥≠·]/.test(value) || /\d/.test(value);
  }

  for (const match of stripped.matchAll(
    /[\p{L}\p{N}][\p{L}\p{N}+\-*/^=<>≤≥≠·]{2,30}/gu,
  )) {
    if (!carriesMath(match[0])) {
      continue;
    }
    const compact = foldForSearch(match[0]).folded.replace(/ /g, "");
    if (compact.length >= 3 && compact.length <= 24) {
      snippets.push(compact);
    }
  }

  for (const line of stripped.split("\n")) {
    const compact = foldForSearch(line).folded.replace(/ /g, "");
    if (compact.length >= 3 && compact.length <= 24 && carriesMath(line)) {
      snippets.push(compact);
    }
  }

  return [...new Set(snippets)];
}

function compactForm(text: string) {
  const folded = foldForSearch(text);
  const chars: string[] = [];
  const map: number[] = [];
  for (let index = 0; index < folded.folded.length; index += 1) {
    if (folded.folded[index] === " ") {
      continue;
    }
    chars.push(folded.folded[index] ?? "");
    map.push(folded.map[index] ?? 0);
  }
  return { text: chars.join(""), map };
}

function compactRange(map: number[], at: number, length: number) {
  const start = map[at] ?? 0;
  const last = map[at + length - 1] ?? start;
  return { start, end: last + 1 };
}

const LATEX_SYMBOLS: Record<string, string> = {
  alpha: "α",
  beta: "β",
  gamma: "γ",
  Gamma: "Γ",
  delta: "δ",
  Delta: "Δ",
  epsilon: "ε",
  varepsilon: "ε",
  zeta: "ζ",
  eta: "η",
  theta: "θ",
  vartheta: "θ",
  Theta: "Θ",
  iota: "ι",
  kappa: "κ",
  lambda: "λ",
  Lambda: "Λ",
  mu: "μ",
  nu: "ν",
  xi: "ξ",
  Xi: "Ξ",
  pi: "π",
  Pi: "Π",
  rho: "ρ",
  varrho: "ρ",
  sigma: "σ",
  Sigma: "Σ",
  tau: "τ",
  upsilon: "υ",
  phi: "φ",
  varphi: "φ",
  Phi: "Φ",
  chi: "χ",
  psi: "ψ",
  Psi: "Ψ",
  omega: "ω",
  Omega: "Ω",
  ell: "l",
  hbar: "h",
  infty: "∞",
  in: "∈",
  ni: "∈",
  notin: "∉",
  neq: "≠",
  ne: "≠",
  le: "≤",
  leq: "≤",
  leqslant: "≤",
  ge: "≥",
  geq: "≥",
  geqslant: "≥",
  ll: "≪",
  gg: "≫",
  cdot: "·",
  cdots: "…",
  ldots: "…",
  dots: "…",
  vdots: "…",
  times: "×",
  div: ":",
  pm: "±",
  mp: "∓",
  ast: "*",
  star: "*",
  bullet: "·",
  circ: "°",
  degree: "°",
  prime: "′",
  sqrt: "√",
  to: "→",
  mapsto: "→",
  rightarrow: "→",
  longrightarrow: "→",
  leftarrow: "←",
  Rightarrow: "⇒",
  implies: "⇒",
  Leftrightarrow: "⇔",
  iff: "⇔",
  approx: "≈",
  sim: "∼",
  cong: "≅",
  propto: "∝",
  equiv: "≡",
  subset: "⊂",
  subseteq: "⊆",
  supset: "⊃",
  supseteq: "⊇",
  cup: "∪",
  bigcup: "∪",
  cap: "∩",
  bigcap: "∩",
  setminus: "\\",
  emptyset: "∅",
  varnothing: "∅",
  angle: "∠",
  triangle: "△",
  perp: "⊥",
  parallel: "∥",
  sum: "Σ",
  prod: "Π",
  int: "∫",
  partial: "∂",
  nabla: "∇",
  forall: "∀",
  exists: "∃",
  land: "∧",
  wedge: "∧",
  lor: "∨",
  vee: "∨",
  neg: "¬",
  lnot: "¬",
  mid: "|",
  vert: "|",
  lvert: "|",
  rvert: "|",
  lfloor: "⌊",
  rfloor: "⌋",
  lceil: "⌈",
  rceil: "⌉",
  langle: "⟨",
  rangle: "⟩",
  percent: "%",
};

const LATEX_NAMES = new Set([
  "sin",
  "cos",
  "tan",
  "cot",
  "tg",
  "cotg",
  "sec",
  "csc",
  "log",
  "ln",
  "lg",
  "exp",
  "lim",
  "limsup",
  "liminf",
  "max",
  "min",
  "sup",
  "inf",
  "arcsin",
  "arccos",
  "arctan",
  "arccot",
  "sinh",
  "cosh",
  "tanh",
  "det",
  "dim",
  "deg",
  "gcd",
  "mod",
  "bmod",
  "pmod",
]);

const LATEX_UNWRAP = new Set([
  "mathbb",
  "mathrm",
  "mathbf",
  "mathit",
  "mathsf",
  "mathcal",
  "mathfrak",
  "boldsymbol",
  "text",
  "textrm",
  "textbf",
  "textit",
  "mbox",
  "operatorname",
  "vec",
  "overline",
  "underline",
  "overrightarrow",
  "hat",
  "widehat",
  "bar",
  "tilde",
  "widetilde",
  "dot",
  "ddot",
  "check",
  "breve",
  "acute",
  "grave",
]);

const LATEX_DROP = new Set([
  "left",
  "right",
  "big",
  "Big",
  "bigg",
  "Bigg",
  "bigl",
  "bigr",
  "Bigl",
  "Bigr",
  "limits",
  "nolimits",
  "displaystyle",
  "textstyle",
  "scriptstyle",
  "quad",
  "qquad",
  ",",
  ";",
  ":",
  "!",
]);

function braceAt(value: string, open: number) {
  let depth = 0;
  for (let index = open; index < value.length; index += 1) {
    const char = value[index];
    if (char === "\\") {
      index += 1;
      continue;
    }
    if (char === "{") {
      depth += 1;
    } else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        return index;
      }
    }
  }
  return -1;
}

function readGroup(value: string, at: number) {
  let cursor = at;
  while (cursor < value.length && /\s/.test(value[cursor] ?? "")) {
    cursor += 1;
  }
  if (value[cursor] === "{") {
    const close = braceAt(value, cursor);
    if (close > cursor) {
      return { body: value.slice(cursor + 1, close), next: close + 1 };
    }
  }
  if (value[cursor] === "\\") {
    const command = value.slice(cursor).match(/^\\[a-zA-Z]+/);
    if (command) {
      return { body: command[0], next: cursor + command[0].length };
    }
  }
  if (cursor < value.length) {
    return { body: value[cursor] ?? "", next: cursor + 1 };
  }
  return { body: "", next: cursor };
}

function joinToken(out: string, token: string) {
  const word = /[\p{L}\p{N}]/u;
  const glue = word.test(out.at(-1) ?? "") && word.test(token[0] ?? "");
  return out + (glue ? " " : "") + token;
}

function expandLatex(value: string, depth = 0): string {
  if (depth > 6) {
    return value;
  }

  let out = "";
  let index = 0;

  while (index < value.length) {
    const char = value[index] ?? "";

    if (char === "^" || char === "_") {
      const body = readGroup(value, index + 1);
      out += expandLatex(body.body, depth + 1);
      index = body.next;
      continue;
    }

    if (char !== "\\") {
      if (char === "{" || char === "}") {
        out += " ";
        index += 1;
        continue;
      }
      out += char;
      index += 1;
      continue;
    }

    const command = value.slice(index).match(/^\\([a-zA-Z]+)\*?/);
    if (!command) {
      out += value.slice(index + 1, index + 2) === "\\" ? "\n" : " ";
      index += 2;
      continue;
    }

    const name = command[1] ?? "";
    let cursor = index + command[0].length;

    if (name === "frac" || name === "dfrac" || name === "tfrac" || name === "binom") {
      const top = readGroup(value, cursor);
      const bottom = readGroup(value, top.next);
      out += ` ${expandLatex(top.body, depth + 1)} ${expandLatex(bottom.body, depth + 1)} `;
      index = bottom.next;
      continue;
    }

    if (name === "sqrt") {
      if (value[cursor] === "[") {
        const close = value.indexOf("]", cursor);
        cursor = close === -1 ? cursor : close + 1;
      }
      const body = readGroup(value, cursor);
      out += ` √${expandLatex(body.body, depth + 1)} `;
      index = body.next;
      continue;
    }

    if (LATEX_UNWRAP.has(name)) {
      const body = readGroup(value, cursor);
      out += expandLatex(body.body, depth + 1);
      index = body.next;
      continue;
    }

    if (name === "begin" || name === "end") {
      const body = readGroup(value, cursor);
      out += name === "begin" ? " " : "\n";
      index = body.next;
      continue;
    }

    if (LATEX_DROP.has(name)) {
      out += " ";
      index = cursor;
      continue;
    }

    const symbol = LATEX_SYMBOLS[name];
    if (symbol) {
      out = joinToken(out, symbol);
      index = cursor;
      continue;
    }

    out = LATEX_NAMES.has(name) ? joinToken(out, name) : `${out} `;
    index = cursor;
  }

  return out;
}

export function plainMath(value: string) {
  let out = value
    .replace(/\\\\/g, "\n")
    .replace(/\$\$?/g, " ")
    .replace(/\\[()[\]]/g, " ");
  out = expandLatex(out);
  out = out.replace(/[\^_]/g, "").replace(/&/g, " ");
  out = out.replace(/[^\S\n]+/g, " ");
  return out
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .join("\n");
}

function looksLikeFormula(value: string) {
  const compact = value.replace(/\s+/g, "");
  if (compact.length === 0 || !/[=+\-*/^<>≤≥≠]/.test(compact)) {
    return false;
  }
  const letters = (compact.match(/\p{L}/gu) ?? []).length;
  const words = (value.match(/\p{L}{3,}/gu) ?? []).length;
  return words <= 4 && letters <= compact.length * 0.75;
}

type SourceProfile = {
  content: string[];
  formulas: string[];
};

function profileSource(source: string): SourceProfile {
  const content = foldForSearch(source)
    .folded.split(" ")
    .filter(
      (word) =>
        word.length >= 5 && !STOPWORDS.has(word) && !GENERIC_WORDS.has(word),
    );
  return { content, formulas: formulaSnippetsFromQuery(source) };
}

function chunkCarries(chunk: string, profile: SourceProfile) {
  const words = profile.content.filter((word) => chunk.includes(word)).length;
  const formulas = profile.formulas.filter(
    (snippet) =>
      snippet.length >= 3 &&
      (chunk.includes(snippet) || snippet.includes(chunk)),
  ).length;
  return { words, formulas };
}

function usefulChunk(chunk: string, profile: SourceProfile) {
  if (chunk.length < 3) {
    return false;
  }
  const carried = chunkCarries(chunk, profile);
  return carried.words > 0 || carried.formulas > 0;
}

function minChunkLength(source: string) {
  return looksLikeFormula(source) || /[0-9]/.test(source) ? 3 : 6;
}

function sitsOnWords(text: string, start: number, end: number) {
  const word = /[\p{L}\p{N}]/u;
  const opens = start === 0 || !word.test(text[start - 1] ?? "");
  const closes = end >= text.length || !word.test(text[end] ?? "");
  return opens && closes;
}

function snapToTokens(text: string, start: number, end: number) {
  let from = start;
  let to = end;
  if (from > 0 && /[\p{L}\p{N}]/u.test(text[from - 1] ?? "") && /[\p{L}\p{N}]/u.test(text[from] ?? "")) {
    while (from < to && /[\p{L}\p{N}]/u.test(text[from] ?? "")) {
      from += 1;
    }
    while (from < to && /\s/.test(text[from] ?? "")) {
      from += 1;
    }
  }
  if (to < text.length && /[\p{L}\p{N}]/u.test(text[to] ?? "") && /[\p{L}\p{N}]/u.test(text[to - 1] ?? "")) {
    while (to > from && /[\p{L}\p{N}]/u.test(text[to - 1] ?? "")) {
      to -= 1;
    }
  }
  return { start: from, end: to };
}

function snapFormulaEdges(text: string, start: number, end: number) {
  let from = start;
  let to = end;
  const tail = text.slice(end).match(/^(?:[ \t]*[+\-*/=][ \t]*[A-Za-z0-9]+)+/);
  if (tail && tail[0].length <= 28) {
    to = end + tail[0].length;
  }
  const head = text.slice(Math.max(0, start - 28), start);
  const prefix = head.match(/(?:[A-Za-z0-9]+[ \t]*[+\-*/=][ \t]*)+$/);
  if (prefix) {
    from = start - prefix[0].length;
  }
  return { start: from, end: to };
}

function countOccurrences(hay: string, chunk: string) {
  if (!chunk) {
    return 0;
  }
  let count = 0;
  let from = 0;
  while (from <= hay.length - chunk.length) {
    const at = hay.indexOf(chunk, from);
    if (at === -1) {
      break;
    }
    count += 1;
    from = at + Math.max(chunk.length, 1);
  }
  return count;
}

function neighborhoodScore(text: string, start: number, end: number, tokens: string[]) {
  const around = foldForSearch(
    text.slice(Math.max(0, start - 70), Math.min(text.length, end + 70)),
  ).folded;
  let hits = 0;
  for (const token of tokens) {
    if (token.length >= 5 && around.includes(token)) {
      hits += 1;
    }
  }
  return hits;
}

type TextHit = {
  start: number;
  end: number;
  score: number;
};

function bestPlacement(
  chunk: string,
  text: string,
  hay: { text: string; map: number[] },
  tokens: string[],
  profile: SourceProfile,
  source: string,
): TextHit | null {
  let best: TextHit | null = null;
  let from = 0;
  const formulaChunk = chunkCarries(chunk, profile).formulas > 0;

  while (from <= hay.text.length - chunk.length) {
    const at = hay.text.indexOf(chunk, from);
    if (at === -1) {
      break;
    }
    const range = compactRange(hay.map, at, chunk.length);
    if (!formulaChunk && !sitsOnWords(text, range.start, range.end)) {
      from = at + 1;
      continue;
    }
    const snappedTokens = snapToTokens(text, range.start, range.end);
    if (snappedTokens.end - snappedTokens.start >= 3) {
      const snapped = looksLikeFormula(source)
        ? snapFormulaEdges(text, snappedTokens.start, snappedTokens.end)
        : snappedTokens;
      const hit = scoreHit(
        text,
        snapped.start,
        snapped.end,
        chunk,
        tokens,
        hay.text,
        source,
        profile,
      );
      if (!best || hit.score > best.score) {
        best = hit;
      }
    }
    from = at + 1;
  }

  return best;
}

function longestHitInText(needle: string, text: string, tokens: string[]): TextHit | null {
  const trimmed = needle.trim();
  if (trimmed.length < 3 || text.length === 0) {
    return null;
  }

  const hay = compactForm(text);
  const need = compactForm(trimmed);
  if (need.text.length < 3 || hay.text.length === 0) {
    return null;
  }
  const profile = profileSource(trimmed);

  const foldedHay = foldForSearch(text);
  const foldedNeed = foldForSearch(trimmed);
  if (usefulChunk(need.text, profile)) {
    let at = foldedHay.folded.indexOf(foldedNeed.folded);
    while (at >= 0) {
      const start = foldedHay.map[at] ?? 0;
      const end = (foldedHay.map[at + foldedNeed.folded.length - 1] ?? start) + 1;
      if (sitsOnWords(text, start, end)) {
        const snapped = looksLikeFormula(trimmed)
          ? snapFormulaEdges(text, start, end)
          : { start, end };
        return scoreHit(
          text,
          snapped.start,
          snapped.end,
          need.text,
          tokens,
          hay.text,
          trimmed,
          profile,
        );
      }
      at = foldedHay.folded.indexOf(foldedNeed.folded, at + 1);
    }
  }

  const minimum = minChunkLength(trimmed);
  const chunks = new Set<string>();

  for (let from = 0; from + minimum <= need.text.length; from += 1) {
    const slice = need.text.slice(from);
    let low = minimum;
    let high = slice.length;
    let good = 0;
    while (low <= high) {
      const mid = (low + high) >> 1;
      if (hay.text.includes(slice.slice(0, mid))) {
        good = mid;
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }
    if (good < minimum) {
      continue;
    }
    const chunk = slice.slice(0, good);
    if (usefulChunk(chunk, profile)) {
      chunks.add(chunk);
    }
  }

  let best: TextHit | null = null;
  for (const chunk of chunks) {
    const hit = bestPlacement(chunk, text, hay, tokens, profile, trimmed);
    if (hit && (!best || hit.score > best.score)) {
      best = hit;
    }
  }

  return best;
}

function scoreHit(
  text: string,
  start: number,
  end: number,
  chunk: string,
  tokens: string[],
  compactHay: string,
  source: string,
  profile: SourceProfile,
): TextHit {
  const count = Math.max(1, countOccurrences(compactHay, chunk));
  const rarity = 3.2 / count ** 0.6;
  const near = neighborhoodScore(text, start, end, tokens);
  const carried = chunkCarries(chunk, profile);
  const formula = carried.formulas > 0;
  const operators = formula
    ? (text.slice(start, end).match(/[=+\-*/·<>≤≥≠]/g) ?? []).length
    : 0;
  const lengthScore = Math.min(chunk.length, 80);
  const sourceBonus = looksLikeFormula(source)
    ? 8
    : source.includes("?")
      ? 0.55
      : 1.35;
  return {
    start,
    end,
    score:
      lengthScore *
      rarity *
      (1 + near * 0.55) *
      (1 + carried.words * 0.5) *
      (1 + Math.min(operators, 4) * 0.6) *
      (formula ? 3.2 : 1) *
      sourceBonus,
  };
}

function locateCandidates(query: string) {
  const lines = query
    .split("\n")
    .flatMap((line) => plainMath(line).split("\n"))
    .filter((line) => line.length >= 3);
  const candidates: string[] = [];

  function add(value: string) {
    const next = value.trim();
    if (next.length >= 3 && !candidates.includes(next)) {
      candidates.push(next);
    }
  }

  for (const line of lines) {
    if (!line.includes("?")) {
      add(line);
    }
  }
  for (const line of lines) {
    add(line);
  }

  return candidates;
}

const STATEMENT_BREAK = /[.!?;:•·]/;
const MAX_BACK = 150;
const MAX_FORWARD = 190;
const MAX_STATEMENT = 260;

function trimEdges(text: string, start: number, end: number) {
  let from = start;
  let to = end;
  while (from < to && /\s/.test(text[from] ?? "")) {
    from += 1;
  }
  while (to > from && /\s/.test(text[to - 1] ?? "")) {
    to -= 1;
  }
  return { start: from, end: to };
}

function wrapsLine(text: string, at: number) {
  return text[at] === "\n" && text[at + 1] !== "\n" && text[at - 1] !== "\n";
}

function expandToStatement(text: string, start: number, end: number) {
  const floor = 0;
  const ceiling = text.length;
  let from = start;
  let to = end;
  let wrapsBack = 0;
  let wrapsForward = 0;

  while (from > floor && start - from < MAX_BACK) {
    const previous = text[from - 1] ?? "";
    if (previous === "\n") {
      if (wrapsBack >= 1 || !wrapsLine(text, from - 1)) {
        break;
      }
      wrapsBack += 1;
      from -= 1;
      continue;
    }
    if (STATEMENT_BREAK.test(previous)) {
      break;
    }
    from -= 1;
  }
  while (from > floor && /[\p{L}\p{N}]/u.test(text[from - 1] ?? "")) {
    from -= 1;
  }

  while (to < ceiling && to - end < MAX_FORWARD) {
    const char = text[to] ?? "";
    if (char === "•" || char === "·") {
      break;
    }
    if (char === "\n") {
      if (wrapsForward >= 1 || !wrapsLine(text, to)) {
        break;
      }
      wrapsForward += 1;
      to += 1;
      continue;
    }
    to += 1;
    if (STATEMENT_BREAK.test(char)) {
      break;
    }
  }
  while (to < ceiling && /[\p{L}\p{N}]/u.test(text[to] ?? "")) {
    to += 1;
  }

  const trimmed = trimEdges(text, from, to);
  if (trimmed.end - trimmed.start > MAX_STATEMENT || trimmed.end <= trimmed.start) {
    return trimEdges(text, start, end);
  }
  return trimmed;
}

function lineBounds(text: string, start: number, end: number) {
  let from = start;
  while (from > 0 && text[from - 1] !== "\n") {
    from -= 1;
  }
  let to = end;
  while (to < text.length && text[to] !== "\n") {
    to += 1;
  }
  return trimEdges(text, from, to);
}

function looksLikeTableLine(text: string) {
  const trimmed = text.trim();
  if (trimmed.length < 8 || trimmed.length > 150) {
    return false;
  }
  if (/[.!?]\s*$/.test(trimmed)) {
    return false;
  }
  return /[∈∞∪∩]|[+\-−]\s*∞|=\s*[+\-−∞]|\([^)]*,[^)]*\)/.test(trimmed);
}

function excerpt(text: string, start: number, end: number) {
  let core = trimEdges(text, start, end);
  const line = lineBounds(text, core.start, core.end);
  const lineText = text.slice(line.start, line.end);

  let statement = expandToStatement(text, core.start, core.end);
  if (
    looksLikeTableLine(lineText) &&
    core.start >= line.start &&
    core.end <= line.end
  ) {
    statement = line;
    core = line;
  }

  const from = Math.max(0, statement.start - 70);
  const to = Math.min(text.length, statement.end + 90);
  const slice = (at: number, until: number) =>
    normalizePdfArtifacts(text.slice(at, until));
  return {
    before:
      (from > 0 ? "…" : "") + slice(from, statement.start).trimStart(),
    match: slice(statement.start, statement.end),
    after:
      slice(statement.end, to).trimEnd() + (to < text.length ? "…" : ""),
    start: statement.start,
    end: statement.end,
    core: slice(core.start, core.end),
    coreStart: core.start,
    coreEnd: core.end,
  };
}

function addRange(
  ranges: Array<{ start: number; end: number; score: number }>,
  seen: Set<string>,
  start: number,
  end: number,
  score: number,
) {
  if (end <= start) {
    return;
  }
  const key = `${start}:${end}`;
  if (seen.has(key)) {
    return;
  }
  seen.add(key);
  ranges.push({ start, end, score });
}

export function findExactFoldedRanges(text: string, needle: string) {
  const ranges: Array<{ start: number; end: number; score: number }> = [];
  const seen = new Set<string>();
  const raw = needle.trim();
  if (raw.length < 3 || text.length === 0) {
    return ranges;
  }

  let from = 0;
  while (from < text.length) {
    const at = text.indexOf(raw, from);
    if (at === -1) {
      break;
    }
    addRange(ranges, seen, at, at + raw.length, raw.length);
    from = at + Math.max(raw.length, 1);
  }
  if (ranges.length > 0) {
    return ranges;
  }

  const haystack = foldForSearch(text);
  const foldedNeedle = foldForSearch(needle);
  if (foldedNeedle.folded.length < 3) {
    return ranges;
  }

  from = 0;
  while (from < haystack.folded.length) {
    const at = haystack.folded.indexOf(foldedNeedle.folded, from);
    if (at === -1) {
      break;
    }
    const start = haystack.map[at] ?? 0;
    const last = haystack.map[at + foldedNeedle.folded.length - 1] ?? start;
    addRange(ranges, seen, start, last + 1, foldedNeedle.folded.length);
    from = at + Math.max(foldedNeedle.folded.length, 1);
  }
  if (ranges.length > 0) {
    return ranges;
  }

  const compact = compactForm(text);
  const compactNeedle = foldedNeedle.folded.replace(/ /g, "");
  if (compactNeedle.length < 3) {
    return ranges;
  }

  from = 0;
  while (from < compact.text.length) {
    const at = compact.text.indexOf(compactNeedle, from);
    if (at === -1) {
      break;
    }
    const range = compactRange(compact.map, at, compactNeedle.length);
    addRange(ranges, seen, range.start, range.end, compactNeedle.length);
    from = at + compactNeedle.length;
  }

  return ranges;
}

export function queryLooksInText(query: string, text: string) {
  const hay = text.trim();
  const needle = query.trim();
  if (!hay || !needle) {
    return 0;
  }

  const compact = compactForm(hay).text;
  let score = 0;

  for (const snippet of formulaSnippetsFromQuery(needle)) {
    if (snippet.length >= 3 && compact.includes(snippet)) {
      score += snippet.length >= 6 ? 4 : 2.2;
    }
  }

  const wanted = contentWords(needle);
  const present = foldForSearch(hay).folded.split(" ");
  for (const word of wanted) {
    if (present.some((item) => item === word || (word.length >= 6 && item.startsWith(word.slice(0, 6))))) {
      score += word.length >= 6 ? 1.4 : 0.7;
    }
  }

  return score;
}

type Passage = {
  page: number;
  start: number;
  end: number;
  text: string;
};

type SourceIndex = {
  passages: Passage[];
  documentFrequency: Map<string, number>;
  total: number;
};

type FocusTerm = {
  word: string;
  stem: string;
};

type QueryFocus = {
  primary: string;
  primaryTerms: FocusTerm[];
  contextTerms: FocusTerm[];
  formulas: string[];
};

const PASSAGE_TARGET = 190;

function stemOf(word: string) {
  return word.length >= 5 ? word.slice(0, 5) : word;
}

function foldedWords(text: string) {
  const folded = foldForSearch(text);
  const words: Array<{ word: string; start: number; end: number }> = [];
  let at = 0;

  while (at < folded.folded.length) {
    if (folded.folded[at] === " ") {
      at += 1;
      continue;
    }
    let to = at;
    while (to < folded.folded.length && folded.folded[to] !== " ") {
      to += 1;
    }
    const start = folded.map[at] ?? 0;
    words.push({
      word: folded.folded.slice(at, to),
      start,
      end: (folded.map[to - 1] ?? start) + 1,
    });
    at = to;
  }

  return words;
}

function usefulTerm(word: string) {
  return word.length >= 3 && !STOPWORDS.has(word);
}

function indexTerms(text: string): FocusTerm[] {
  const seen = new Set<string>();
  const terms: FocusTerm[] = [];

  for (const entry of foldedWords(plainMath(text))) {
    if (!usefulTerm(entry.word) || seen.has(entry.word)) {
      continue;
    }
    seen.add(entry.word);
    terms.push({ word: entry.word, stem: stemOf(entry.word) });
  }

  return terms;
}

function passageTerms(text: string) {
  const words = new Set<string>();
  const stems = new Set<string>();

  for (const entry of foldedWords(text)) {
    if (!usefulTerm(entry.word)) {
      continue;
    }
    words.add(entry.word);
    stems.add(stemOf(entry.word));
  }

  return { words, stems };
}

function termHit(
  term: FocusTerm,
  words: Set<string>,
  stems: Set<string>,
): number {
  if (words.has(term.word)) {
    return 1;
  }
  return stems.has(term.stem) ? 0.6 : 0;
}

function splitPassages(page: SourcePage): Passage[] {
  const passages: Passage[] = [];
  const lines: Array<{ start: number; end: number }> = [];
  let lineStart = 0;

  for (let index = 0; index <= page.text.length; index += 1) {
    if (index < page.text.length && page.text[index] !== "\n") {
      continue;
    }
    if (index > lineStart) {
      lines.push({ start: lineStart, end: index });
    }
    lineStart = index + 1;
  }

  function push(start: number, end: number) {
    const trimmed = trimEdges(page.text, start, end);
    if (trimmed.end - trimmed.start < 3) {
      return;
    }
    passages.push({
      page: page.page,
      start: trimmed.start,
      end: trimmed.end,
      text: page.text.slice(trimmed.start, trimmed.end),
    });
  }

  let groupStart = -1;
  let groupEnd = -1;

  for (const line of lines) {
    if (groupStart < 0) {
      groupStart = line.start;
    }
    groupEnd = line.end;

    const grown = groupEnd - groupStart;
    const closes = /[.!?:]\s*$/.test(page.text.slice(line.start, line.end));
    if (closes || grown >= PASSAGE_TARGET) {
      push(groupStart, groupEnd);
      groupStart = -1;
    }
  }

  if (groupStart >= 0) {
    push(groupStart, groupEnd);
  }

  return passages;
}

function buildIndex(pages: SourcePage[]): SourceIndex {
  const passages = pages.flatMap((page) => splitPassages(page));
  const documentFrequency = new Map<string, number>();

  for (const passage of passages) {
    for (const stem of passageTerms(passage.text).stems) {
      documentFrequency.set(stem, (documentFrequency.get(stem) ?? 0) + 1);
    }
  }

  return { passages, documentFrequency, total: Math.max(passages.length, 1) };
}

function termWeight(index: SourceIndex, term: string) {
  const seen = index.documentFrequency.get(term) ?? 0;
  return Math.log(1 + index.total / (1 + seen));
}

function focusOf(query: string): QueryFocus {
  const lines = query
    .split("\n")
    .flatMap((line) => plainMath(line).split("\n"))
    .map((line) => line.trim())
    .filter((line) => line.length >= 2);

  const primary = lines[0] ?? "";
  const context = lines.slice(1).join(" ");

  const primaryTerms = indexTerms(primary);
  const claimed = new Set(primaryTerms.map((term) => term.stem));

  return {
    primary,
    primaryTerms,
    contextTerms: indexTerms(context).filter((term) => !claimed.has(term.stem)),
    formulas: formulaSnippetsFromQuery(primary),
  };
}

function scorePassage(passage: Passage, focus: QueryFocus, index: SourceIndex) {
  const { words, stems } = passageTerms(passage.text);
  const compact = compactForm(passage.text).text;
  let score = 0;
  let coveredPrimary = 0;
  let coveredContext = 0;

  for (const term of focus.primaryTerms) {
    const hit = termHit(term, words, stems);
    if (hit > 0) {
      score += termWeight(index, term.stem) * 3 * hit;
      coveredPrimary += hit;
    }
  }
  for (const term of focus.contextTerms) {
    const hit = termHit(term, words, stems);
    if (hit > 0) {
      score += termWeight(index, term.stem) * hit;
      coveredContext += hit;
    }
  }
  for (const snippet of focus.formulas) {
    if (snippet.length >= 3 && compact.includes(snippet)) {
      score += 3 + Math.min(snippet.length, 18) * 0.6;
    }
  }

  if (score === 0) {
    return 0;
  }

  const primaryCoverage =
    focus.primaryTerms.length > 0 ? coveredPrimary / focus.primaryTerms.length : 0.5;
  const contextCoverage =
    focus.contextTerms.length > 0 ? coveredContext / focus.contextTerms.length : 0.5;
  const dilution = 1 + 0.35 * Math.max(0, passage.text.length / 130 - 1);

  return (
    (score *
      (0.55 + 0.45 * primaryCoverage) *
      (0.6 + 0.4 * contextCoverage)) /
    dilution
  );
}

type WeightedSpan = {
  start: number;
  end: number;
  weight: number;
  term: string;
};

function spansInPassage(passage: Passage, focus: QueryFocus, index: SourceIndex) {
  const spans: WeightedSpan[] = [];
  const compact = compactForm(passage.text);
  const lookup = new Map<string, { weight: number; stem: string }>();

  for (const term of focus.primaryTerms) {
    lookup.set(term.word, { weight: 3, stem: term.stem });
    if (!lookup.has(term.stem)) {
      lookup.set(term.stem, { weight: 3 * 0.6, stem: term.stem });
    }
  }
  for (const term of focus.contextTerms) {
    if (!lookup.has(term.word)) {
      lookup.set(term.word, { weight: 0.8, stem: term.stem });
    }
    if (!lookup.has(term.stem)) {
      lookup.set(term.stem, { weight: 0.8 * 0.6, stem: term.stem });
    }
  }

  for (const entry of foldedWords(passage.text)) {
    if (!usefulTerm(entry.word)) {
      continue;
    }
    const found = lookup.get(entry.word) ?? lookup.get(stemOf(entry.word));
    if (!found) {
      continue;
    }
    spans.push({
      start: entry.start,
      end: entry.end,
      weight: termWeight(index, found.stem) * found.weight,
      term: found.stem,
    });
  }

  for (const snippet of focus.formulas) {
    if (snippet.length < 3) {
      continue;
    }
    let at = compact.text.indexOf(snippet);
    while (at >= 0) {
      const range = compactRange(compact.map, at, snippet.length);
      spans.push({
        start: range.start,
        end: range.end,
        weight: 4 + Math.min(snippet.length, 18) * 0.7,
        term: `formula:${snippet}`,
      });
      at = compact.text.indexOf(snippet, at + 1);
    }
  }

  return spans.sort((left, right) => left.start - right.start);
}

function coreFromSpans(passage: Passage, spans: WeightedSpan[]) {
  if (spans.length === 0) {
    return null;
  }

  let bestValue = Number.NEGATIVE_INFINITY;
  let bestStart = spans[0]?.start ?? 0;
  let bestEnd = spans[0]?.end ?? 0;

  for (let from = 0; from < spans.length; from += 1) {
    const anchor = spans[from];
    if (!anchor) {
      continue;
    }
    let sum = 0;
    let end = anchor.start;
    const counted = new Set<string>();
    for (let to = from; to < spans.length; to += 1) {
      const span = spans[to];
      if (!span || span.end - anchor.start > 150) {
        break;
      }
      if (!counted.has(span.term)) {
        counted.add(span.term);
        sum += span.weight;
      }
      end = Math.max(end, span.end);
      const slice = passage.text.slice(anchor.start, end);
      const blocks = slice.match(/\n[^\S\n]*\n/g)?.length ?? 0;
      const value = sum - slice.length * 0.02 - blocks * 2;
      if (value > bestValue) {
        bestValue = value;
        bestStart = anchor.start;
        bestEnd = end;
      }
    }
  }

  const trimmed = trimEdges(passage.text, bestStart, bestEnd);
  if (trimmed.end - trimmed.start < 2) {
    return null;
  }
  return { start: passage.start + trimmed.start, end: passage.start + trimmed.end };
}

function verbatimCoverage(hit: TextHit, text: string, candidate: string) {
  const found = compactForm(text.slice(hit.start, hit.end)).text.length;
  const wanted = compactForm(candidate).text.length;
  if (wanted === 0) {
    return 0;
  }
  return found / wanted;
}

function indexedMatches(
  pages: SourcePage[],
  index: SourceIndex,
  focus: QueryFocus,
): SourceMatch[] {
  const byPage = new Map<number, { score: number; match: SourceMatch }>();

  for (const passage of index.passages) {
    const score = scorePassage(passage, focus, index);
    if (score <= 0) {
      continue;
    }
    const current = byPage.get(passage.page);
    if (current && current.score >= score) {
      continue;
    }
    const spans = spansInPassage(passage, focus, index);
    const core = coreFromSpans(passage, spans);
    if (!core) {
      continue;
    }
    const page = pages.find((item) => item.page === passage.page);
    if (!page) {
      continue;
    }
    byPage.set(passage.page, {
      score,
      match: {
        page: passage.page,
        occurrence: 0,
        score,
        ...excerpt(page.text, core.start, core.end),
      },
    });
  }

  return [...byPage.values()].map((entry) => entry.match);
}

export function locateAllInSource(query: string, pages: SourcePage[]): SourceMatch[] {
  if (!query.trim() || pages.length === 0) {
    return [];
  }

  const candidates = locateCandidates(query);
  const tokens = contentWords(candidates.slice(0, 2).join(" "));
  const focus = focusOf(query);
  const verbatim: SourceMatch[] = [];
  let trustVerbatim = false;

  for (const page of pages) {
    let best: TextHit | null = null;
    let answer: TextHit | null = null;

    for (const candidate of candidates) {
      const hit = longestHitInText(candidate, page.text, tokens);
      if (!hit) {
        continue;
      }
      const fromAnswer = candidate === focus.primary;
      if (verbatimCoverage(hit, page.text, candidate) >= (fromAnswer ? 0.55 : 0.8)) {
        trustVerbatim = true;
        if (fromAnswer && (!answer || hit.score > answer.score)) {
          answer = hit;
        }
      }
      if (!best || hit.score > best.score) {
        best = hit;
      }
    }

    const chosen = answer ?? best;
    if (!chosen || chosen.end - chosen.start < 3) {
      continue;
    }
    const snippet = page.text.slice(chosen.start, chosen.end).trim();
    if (snippet.length < 3) {
      continue;
    }
    verbatim.push({
      page: page.page,
      occurrence: 0,
      score: answer ? Math.max(chosen.score, best?.score ?? 0) : chosen.score,
      ...excerpt(page.text, chosen.start, chosen.end),
    });
  }

  const answerless =
    focus.primaryTerms.length === 0 && focus.formulas.length === 0;
  const useVerbatim = trustVerbatim || answerless;
  const ranked = useVerbatim
    ? verbatim
    : indexedMatches(pages, buildIndex(pages), focus);
  const minimum = useVerbatim ? 2.2 : 2.5;

  ranked.sort((left, right) => {
    if (right.score !== left.score) {
      return right.score - left.score;
    }
    return left.page - right.page;
  });

  const best = ranked[0];
  if (!best || best.score < minimum) {
    return useVerbatim || verbatim.length === 0
      ? []
      : verbatim
          .sort((left, right) => right.score - left.score)
          .filter((hit) => hit.score >= 2.2)
          .slice(0, 1);
  }

  return ranked.filter((hit) => hit.score >= best.score * 0.86).slice(0, 2);
}

export function locateInSource(query: string, pages: SourcePage[]): SourceMatch | null {
  return locateAllInSource(query, pages)[0] ?? null;
}

export function overlappingIndices(
  spans: Array<{ start: number; end: number }>,
  start: number,
  end: number,
) {
  return spans.flatMap((span, index) =>
    span.start < end && span.end > start ? [index] : [],
  );
}

export function sourceQueryForQuestion(question: {
  sourceQuote?: string | null;
  question: string;
  explanation: string;
  options?: string[];
  correctIndex?: number;
}) {
  const quote = question.sourceQuote?.trim();
  const correct = question.options?.[question.correctIndex ?? -1]?.trim();
  const primary = quote && quote.length >= 8 ? quote : correct;

  return [primary, question.question]
    .filter((value): value is string => Boolean(value && value.trim()))
    .join("\n");
}

export { escapeRegExp };
