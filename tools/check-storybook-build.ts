#!/usr/bin/env bun
/**
 * Read what `storybook build` wrote and fail if it is not the Storybook T-154
 * set up. Runs as the second half of `bun run build-storybook`.
 *
 * `storybook build` itself succeeds in two ways that matter here:
 *
 * - With the `globals.css` import gone from `.storybook/preview.ts`, every
 *   story renders unstyled and the build still passes. So the emitted CSS
 *   must define the site's tokens and the utilities the components use.
 * - With a story file deleted or a story renamed, the build still passes. So
 *   the index must list every story in REQUIRED_STORIES.
 *
 * Usage: bun tools/check-storybook-build.ts [output dir, default storybook-static]
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { REQUIRED_STORIES } from "../src/storybook/required-stories";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = resolve(ROOT, process.argv[2] ?? "storybook-static");

type IndexEntry = { type: string; title: string; exportName?: string };

const problems: string[] = [];

// Every required story, by title and export name.
const index = JSON.parse(readFileSync(join(OUT, "index.json"), "utf8")) as {
  entries: Record<string, IndexEntry>;
};
const built = new Set(
  Object.values(index.entries)
    .filter((e) => e.type === "story")
    .map((e) => `${e.title}/${e.exportName}`),
);
for (const [title, names] of Object.entries(REQUIRED_STORIES)) {
  for (const name of names) {
    if (!built.has(`${title}/${name}`)) problems.push(`missing story ${title} › ${name}`);
  }
}

// The site's design tokens and Tailwind's output, in the CSS the preview loads.
const assets = join(OUT, "assets");
const css = readdirSync(assets)
  .filter((f) => f.endsWith(".css"))
  .map((f) => readFileSync(join(assets, f), "utf8"))
  .join("\n");
const STYLES: [string, RegExp][] = [
  ["the --ink token from globals.css", /--ink:\s*#1a1c1c/],
  ["the --accent token from globals.css", /--accent:\s*#b34e33/],
  ["Tailwind's bg-ink utility", /\.bg-ink\b[^{]*\{[^}]*var\(--ink\)/],
  ["the .skip-link rule from globals.css", /\.skip-link\s*\{/],
];
for (const [what, pattern] of STYLES) {
  if (!pattern.test(css)) problems.push(`missing ${what} in ${assets}/*.css`);
}

if (problems.length) {
  console.error(`Storybook build check failed (${OUT}):`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
const storyCount = Object.values(REQUIRED_STORIES).flat().length;
console.log(`Storybook build check passed: ${storyCount} required stories built, site styles present.`);
