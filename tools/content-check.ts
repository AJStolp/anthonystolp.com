import { fileURLToPath } from "node:url";
import { checkContent } from "@/content/check";

/**
 * `bun run content:check`, run by prebuild and CI (T-207). Exits 1 naming each problem; a warning
 * is printed and never changes the exit code. A folder given as the first argument is checked in
 * place of content/, which is how the tests run it on a fixture.
 */
const problems = await checkContent({
  contentDir: process.argv[2] ?? fileURLToPath(new URL("../content", import.meta.url)),
  lockedDir: fileURLToPath(new URL("../src/content/locked", import.meta.url)),
  schemaDir: fileURLToPath(new URL("../src/content/schema", import.meta.url)),
  appDir: fileURLToPath(new URL("../src/app", import.meta.url)),
  warn: (line) => console.warn(`content:check warning: ${line}`),
});
if (problems.length > 0) {
  console.error(`content:check found ${problems.length} problem(s):\n${problems.map((p) => `  ${p}`).join("\n")}`);
  process.exit(1);
}
console.log("content:check: every content file parses and links to a real page");
