import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

const REPO = resolve(import.meta.dir, "../..");
const CONFIG = ["package.json", "tsconfig.json", "tsconfig.type-check.json"];
const TIMEOUT_MS = 60_000;

const projects: string[] = [];

afterEach(() => {
  for (const dir of projects.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** Runs this repo's own type-check script over a project holding only `files`. */
function typeCheck(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), "type-check-"));
  projects.push(dir);
  for (const name of CONFIG) copyFileSync(join(REPO, name), join(dir, name));
  symlinkSync(join(REPO, "node_modules"), join(dir, "node_modules"));
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true });
    writeFileSync(join(dir, name), text);
  }
  const { status, stdout, stderr } = spawnSync("bun", ["run", "type-check"], {
    cwd: dir,
    encoding: "utf8",
  });
  return { status, output: `${stdout}${stderr}` };
}

const GOOD = { "src/good.ts": "export const n: number = 1;\n" };

describe("bun run type-check", () => {
  for (const folder of [".next/dev/types", ".next/types"]) {
    test(`passes when a leftover file in ${folder} names a deleted page`, () => {
      const { status, output } = typeCheck({
        ...GOOD,
        [`${folder}/validator.ts`]:
          'export type Gone = typeof import("../gone/page.js");\n',
      });
      expect(output).not.toContain("error TS");
      expect(status).toBe(0);
    }, TIMEOUT_MS);
  }

  for (const file of ["src/bad.ts", "src/bad.tsx", "src/bad.mts"]) {
    test(`fails on a type error in ${file}`, () => {
      const { status, output } = typeCheck({
        ...GOOD,
        [file]: 'export const n: number = "not a number";\n',
      });
      expect(output).toContain(`${file}(1,14): error TS2322`);
      expect(status).not.toBe(0);
    }, TIMEOUT_MS);
  }
});
