import { plainMath } from "../src/lib/source-locate";
import { studyPlainText } from "../src/lib/study-text";

const cases: Array<[string, string]> = [
  ["$y = ax + b$", "y = ax + b"],
  ["$S = \\frac{1}{2}ab\\sin\\gamma$", "S = 1 2 ab sin γ"],
  ["$\\alpha = \\beta = \\gamma = 60^{\\circ}$", "α = β = γ = 60°"],
  ["$v = \\sqrt{a^{2}-\\frac{b^{2}}{4}}$", "v = √a2- b2 4"],
  ["$\\cos \\phi = \\frac{\\vec{u} \\cdot \\vec{v}}{|\\vec{u}| |\\vec{v}|}$", "cos φ = u · v |u| |v|"],
  ["$x_{0} \\in \\mathbb{R}$", "x0 ∈ R"],
  ["$\\lim_{x \\to +\\infty} x^{a} = +\\infty$", "limx → +∞ xa = +∞"],
  ["$\\left(\\frac{f}{g}\\right)' = \\frac{f'g - fg'}{g^{2}}$", "( f g )' = f'g - fg' g2"],
  ["$\\frac{\\frac{a}{b}}{c}$", "a b c"],
  ["$\\sqrt[3]{x}$", "√x"],
  ["$\\binom{n}{k}$", "n k"],
  ["$\\text{obsah} = a \\cdot b$", "obsah = a · b"],
  ["$|r| \\leq 1$", "|r| ≤ 1"],
  ["$D(f) = (-\\infty, +\\infty)$", "D(f) = (-∞, +∞)"],
  ["$\\operatorname{Mod}(x)$", "Mod(x)"],
  ["\\(a^2 + b^2 = c^2\\)", "a2 + b2 = c2"],
  ["$\\begin{cases} x & x > 0 \\\\ -x & x < 0 \\end{cases}$", "x x > 0\n-x x < 0"],
  ["Text bez matematiky", "Text bez matematiky"],
  ["$\\pi r^{2}$", "π r2"],
  ["$\\overline{x} = \\frac{1}{n}\\sum x_i$", "x = 1 n Σ xi"],
];

let failed = 0;

for (const [input, expected] of cases) {
  const actual = plainMath(input);
  const ok = actual === expected;
  if (!ok) {
    failed += 1;
  }
  console.log(`${ok ? "ok  " : "FAIL"} ${JSON.stringify(input)}`);
  if (!ok) {
    console.log(`       čekáno: ${JSON.stringify(expected)}`);
    console.log(`       dostal: ${JSON.stringify(actual)}`);
  }
}

console.log(`\n${cases.length - failed}/${cases.length} prošlo`);

const studyCases: Array<[string, RegExp]> = [
  ["## Lineární funkce\n- $y = ax + b$", /y = ax \+ b/],
  ["Správná odpověď: $r = \\frac{abc}{4S}$", /r = abc 4S/],
  ["[viz graf](ignored) **tučně** $x^2$", /tučně x2/],
];

let studyFailed = 0;
for (const [input, expected] of studyCases) {
  const actual = studyPlainText(input);
  const ok = expected.test(actual);
  if (!ok) {
    studyFailed += 1;
  }
  console.log(`${ok ? "ok  " : "FAIL"} study ${JSON.stringify(input.slice(0, 40))}`);
  if (!ok) {
    console.log(`       čekáno: ${JSON.stringify(expected)}`);
    console.log(`       dostal: ${JSON.stringify(actual)}`);
  }
}

console.log(`\n${studyCases.length - studyFailed}/${studyCases.length} study-text prošlo`);

if (failed > 0 || studyFailed > 0) {
  process.exit(1);
}
