import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext, type AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { AdminNavLinks } from "@/components/admin/AdminNavLinks";

// T-187: the AI written zip reports are gone, and nothing points at them.
const ROOT = join(import.meta.dir, "../..");

const menu = renderToStaticMarkup(
  <AppRouterContext.Provider value={{} as AppRouterInstance}>
    <AdminNavLinks current="leads" />
  </AppRouterContext.Provider>,
);
const links = [...menu.matchAll(/href="([^"]*)"/g)].map((m) => m[1]!);

describe("the admin menu", () => {
  test("links to the six admin areas and not to reports", () => {
    expect(links).toEqual([
      "/admin/leads",
      "/admin/pages",
      "/admin/properties",
      "/admin/newsletter",
      "/admin/links",
      "/admin/device",
    ]);
    expect(menu).not.toContain("Reports");
  });

  test("links only to pages that exist", () => {
    for (const href of links) expect(existsSync(join(ROOT, "src/app", href, "page.tsx"))).toBe(true);
  });
});

describe("the zip reports", () => {
  test.each([
    "src/lib/market-report.ts",
    "src/app/admin/reports",
    "src/components/admin/ReportEditor.tsx",
    "src/app/api/admin/reports",
    "src/app/api/cron/market-reports",
  ])("%s is gone", (path) => {
    expect(existsSync(join(ROOT, path))).toBe(false);
  });

  test("no source file or doc points at them", () => {
    const files = ["src", "docs", "tools", ".storybook", ".github", "tests/e2e"].flatMap((dir) =>
      [...new Bun.Glob("**/*.{ts,tsx,mjs,md,yml}").scanSync({ cwd: join(ROOT, dir), dot: true })].map(
        (file) => `${dir}/${file}`,
      ),
    );
    files.push("CLAUDE.md", "AGENTS.md", "README.md", "vercel.json", ".env.local.example");
    // The search really covers the code and the docs.
    expect(files).toContain("src/components/admin/AdminNavLinks.tsx");
    expect(files).toContain("docs/newsletter/standing-blocks.md");
    expect(files).toContain(".github/workflows/ci.yml");
    const pointer = /admin\/reports|cron\/market-reports|lib\/market-report\b|\.\/market-report\b|ReportEditor|getStatsForReport/;
    const found = files.filter((f) => pointer.test(readFileSync(join(ROOT, f), "utf8")));
    expect(found).toEqual([]);
  });
});
