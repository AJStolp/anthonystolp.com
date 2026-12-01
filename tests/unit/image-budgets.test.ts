import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

// The homepage, Northwoods and listing slots, and the byte ceiling each
// source file has to stay under. The Approach cards are held to buy.webp,
// the card image that already looked right at its size. KB here is 1000 bytes.
const ROOT = resolve(import.meta.dir, "../..");
const PUBLIC = join(ROOT, "public");

const BUY_WEBP_BYTES = statSync(join(PUBLIC, "images/services/buy.webp")).size;

const LIMITS: Record<string, number> = {
  "/images/services/aerial.webp": BUY_WEBP_BYTES,
  "/images/services/home.webp": BUY_WEBP_BYTES,
  "/images/hero-wisco.webp": 300_000,
  "/images/northwoods/hero-pembine.jpg": 400_000,
  "/properties/521-alta-loma.jpg": 250_000,
};

// The files that put those images on the page. The Alta Loma path lives in
// the properties row, which the seed file records.
const SOURCES = [
  "src/components/Approach.tsx",
  "src/components/Hero.tsx",
  "src/app/northwoods/page.tsx",
  "supabase/seed_521_alta_loma.sql",
];

// The originals these replaced. A multi MB file left in public/ is still
// deployed, and still one path edit away from being served again.
const RETIRED = [
  "/images/services/aerial.jpeg",
  "/images/services/home.jpeg",
  "/images/hero-wisco.png",
];

function referencedImagePaths(): string[] {
  const found = new Set<string>();
  for (const file of SOURCES) {
    const text = readFileSync(join(ROOT, file), "utf8");
    for (const m of text.matchAll(/["'](\/(?:images|properties)\/[^"'\s]+)["']/g)) {
      found.add(m[1]);
    }
  }
  return [...found];
}

describe("image sources on the homepage, Northwoods and listing slots", () => {
  const paths = referencedImagePaths();

  test("every image path those files reference exists under public/", () => {
    const missing = paths.filter((p) => !existsSync(join(PUBLIC, p)));
    expect(missing).toEqual([]);
  });

  test("every budgeted image is the one those files actually reference", () => {
    const unreferenced = Object.keys(LIMITS).filter((p) => !paths.includes(p));
    expect(unreferenced).toEqual([]);
  });

  // A referenced image without its own limit is held to buy.webp too, so a
  // new multi MB file cannot slip into these slots unbudgeted.
  test("every referenced image is under its byte limit", () => {
    const over = paths
      .filter((p) => existsSync(join(PUBLIC, p)))
      .map((p) => ({
        path: p,
        bytes: statSync(join(PUBLIC, p)).size,
        limit: LIMITS[p] ?? BUY_WEBP_BYTES,
      }))
      .filter(({ bytes, limit }) => bytes > limit);
    expect(over).toEqual([]);
  });

  test("the multi MB originals are gone from public/", () => {
    const left = RETIRED.filter((p) => existsSync(join(PUBLIC, p)));
    expect(left).toEqual([]);
  });
});
