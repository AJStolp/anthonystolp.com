/**
 * Compares two content snapshots (see snapshot.ts) and exits 1 on any difference, printing each
 * route and field that differs with the first place the text parts ways. A route in one snapshot
 * and not the other is a difference too.
 *
 *   bun tools/content-snapshot/compare.ts <before.json> <after.json>
 */
import { readFileSync } from "node:fs";
import type { Snapshot } from "./snapshot";

const [beforeFile, afterFile] = process.argv.slice(2);
if (!beforeFile || !afterFile) {
  console.error("usage: bun tools/content-snapshot/compare.ts <before.json> <after.json>");
  process.exit(2);
}
const before = JSON.parse(readFileSync(beforeFile, "utf8")) as Record<string, Snapshot>;
const after = JSON.parse(readFileSync(afterFile, "utf8")) as Record<string, Snapshot>;

function firstDifference(a: string, b: string): string {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const from = Math.max(0, i - 60);
  return `\n      before: …${a.slice(from, i + 80)}…\n      after:  …${b.slice(from, i + 80)}…`;
}

const diffs: string[] = [];
for (const route of new Set([...Object.keys(before), ...Object.keys(after)])) {
  const a = before[route];
  const b = after[route];
  if (!a || !b) {
    diffs.push(`${route}: only in ${a ? "before" : "after"}`);
    continue;
  }
  if (a.status !== b.status) diffs.push(`${route}: status ${a.status} became ${b.status}`);
  for (const key of new Set([...Object.keys(a.head), ...Object.keys(b.head)])) {
    if (a.head[key] !== b.head[key]) {
      diffs.push(`${route}: head ${key}: ${JSON.stringify(a.head[key])} became ${JSON.stringify(b.head[key])}`);
    }
  }
  const ja = JSON.stringify(a.jsonLd);
  const jb = JSON.stringify(b.jsonLd);
  if (ja !== jb) diffs.push(`${route}: JSON-LD differs${firstDifference(ja, jb)}`);
  if (a.text !== b.text) diffs.push(`${route}: visible text differs${firstDifference(a.text, b.text)}`);
}

if (diffs.length) {
  console.error(`content-snapshot: ${diffs.length} difference(s)\n  ${diffs.join("\n  ")}`);
  process.exit(1);
}
console.log(`content-snapshot: ${Object.keys(before).length} routes, no difference`);
