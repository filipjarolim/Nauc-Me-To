import { spawnSync } from "node:child_process";

const steps = [
  ["check:latex", "npx", ["tsx", "scripts/check-latex.ts"]],
  ["check:locate", "npx", ["tsx", "scripts/check-locate.ts"]],
  ["check:relate", "npx", ["tsx", "scripts/check-relate.ts"]],
] as const;

let failed = 0;

for (const [label, command, args] of steps) {
  console.log(`\n== ${label} ==`);
  const result = spawnSync(command, args, {
    stdio: "inherit",
    env: process.env,
  });
  if (result.status !== 0) {
    failed += 1;
  }
}

if (failed > 0) {
  console.log(`\n${steps.length - failed}/${steps.length} kontrol prošlo`);
  process.exit(1);
}

console.log(`\nVšechny ${steps.length} kontroly prošly`);
