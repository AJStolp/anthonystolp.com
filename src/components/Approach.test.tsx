import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import raw from "@content/pages/home";
import { load } from "@/content/load";
import { schema } from "@/content/schema/home";
import { Approach } from "./Approach";

// T-146: each "Three ways to start" card is a link, so its photo is not
// decorative and carries alt text that says what the photo shows.
const copy = load(schema, raw, "pages/home.ts").approach;
const html = renderToStaticMarkup(<Approach copy={copy} />);
const images = [...html.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);

describe("Approach card photos", () => {
  test("there are three", () => {
    expect(images).toHaveLength(3);
  });

  for (const photo of ["buy", "home", "aerial"]) {
    test(`${photo} has alt text`, () => {
      const img = images.find((i) => i.includes(`services%2F${photo}.webp`) || i.includes(`services/${photo}.webp`));
      expect(img).toBeDefined();
      const alt = img!.match(/\salt="([^"]*)"/)?.[1] ?? "";
      expect(alt.trim().length).toBeGreaterThan(10);
      expect(alt).not.toMatch(/[–—]/);
    });
  }
});
