import { describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Field, FIELD_TONES, type FieldTone } from "./Field";

// HomeValueFunnel reads ?address= through useSearchParams, which needs the
// Next router outside of a test. An empty query is the plain /home-value load.
// The rest of next/navigation stays real, because bun keeps this fake for every
// test file after this one, and the property page there imports notFound.
const realNavigation = { ...(await import("next/navigation")) };
mock.module("next/navigation", () => ({
  ...realNavigation,
  useSearchParams: () => new URLSearchParams(),
}));
const { LeadForm } = await import("./LeadForm");
const { PropertySignInForm } = await import("./PropertySignInForm");
const { HomeValueFunnel } = await import("./HomeValueFunnel");
const { NewsletterSignup } = await import("./NewsletterSignup");

// ── Contrast, from the tokens in globals.css ───────────────────────────────

const css = readFileSync(join(import.meta.dir, "../app/globals.css"), "utf8");
const root = css.match(/:root\s*{([^}]*)}/)?.[1] ?? "";
const TOKENS: Record<string, string> = { white: "#ffffff", black: "#000000" };
for (const [, name, hex] of root.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)) {
  TOKENS[name] = hex;
}

function rgb(name: string): [number, number, number] {
  const hex = TOKENS[name];
  if (!hex) throw new Error(`no color token "${name}" in globals.css`);
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [
    number,
    number,
    number,
  ];
}

function luminance([r, g, b]: number[]): number {
  const [R, G, B] = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

// A Tailwind text color like `white/60` blended over a solid background.
function contrast(color: string, background: string): number {
  const [name, opacity = "100"] = color.split("/");
  const alpha = Number(opacity) / 100;
  const fg = rgb(name);
  const bg = rgb(background);
  const blended = fg.map((v, i) => v * alpha + bg[i] * (1 - alpha));
  const [hi, lo] = [luminance(blended), luminance(bg)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}

const BACKGROUND: Record<FieldTone, string> = { dark: "ink", light: "white" };
const AA = 4.5;

function placeholderColors(html: string): string[] {
  return [...html.matchAll(/placeholder:text-([a-z]+(?:-[a-z]+)*(?:\/\d+)?)/g)].map(
    (m) => m[1],
  );
}

// The text color class on an element, skipping sizes like text-[13px].
function textColor(className: string): string {
  const color = className.match(/(?:^|\s)text-([a-z]+(?:-[a-z]+)*(?:\/\d+)?)(?=\s|$)/);
  if (!color) throw new Error(`no text color in "${className}"`);
  return color[1];
}

function attr(tag: string, name: string): string | undefined {
  return tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
}

function elementById(html: string, id: string): { className: string; text: string } {
  const match = html.match(
    new RegExp(`<p id="${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}" class="([^"]*)">([^<]*)</p>`),
  );
  if (!match) throw new Error(`no <p id="${id}"> in the markup`);
  return { className: match[1], text: match[2].replace(/&#x27;/g, "'") };
}

describe("contrast", () => {
  // The ticket's own measurements, so the math is known to fail what failed.
  test("the old placeholders measure as the ticket reported, under AA", () => {
    expect(contrast("white/30", "ink")).toBeCloseTo(2.71, 1);
    expect(contrast("ink/50", "white")).toBeCloseTo(3.29, 1);
    expect(contrast("white/30", "ink")).toBeLessThan(AA);
    expect(contrast("ink/30", "white")).toBeLessThan(AA);
  });

  test("an unknown color fails loudly instead of passing", () => {
    expect(() => contrast("cream/60", "ink")).toThrow(/cream/);
  });
});

// ── The shared Field ───────────────────────────────────────────────────────

describe("Field", () => {
  const render = (props: Partial<Parameters<typeof Field>[0]> = {}) =>
    renderToStaticMarkup(
      <Field id="phone" tone="dark" label="Phone" type="tel" {...props} />,
    );
  const input = (html: string) => html.match(/<input[^>]*>/)![0];

  test("a hint is text on screen, and the input is described by it", () => {
    const html = render({ hint: "Only if you'd like a text follow-up" });
    expect(attr(input(html), "aria-describedby")).toBe("phone-hint");
    expect(elementById(html, "phone-hint").text).toBe(
      "Only if you'd like a text follow-up",
    );
    expect(attr(input(html), "placeholder")).toBeUndefined();
  });

  test("an error alongside a hint: the input is described by both", () => {
    const html = render({ hint: "For a quick text", error: "Not a number" });
    expect(attr(input(html), "aria-describedby")).toBe("phone-hint phone-error");
    expect(attr(input(html), "aria-invalid")).toBe("true");
    expect(elementById(html, "phone-error").text).toBe("Not a number");
    expect(elementById(html, "phone-hint").text).toBe("For a quick text");
  });

  test("an error without a hint: the input is described by the error alone", () => {
    const html = render({ error: "Required" });
    expect(attr(input(html), "aria-describedby")).toBe("phone-error");
    expect(html).not.toContain("phone-hint");
  });

  test("no hint and no error: nothing to describe", () => {
    const html = render();
    expect(attr(input(html), "aria-describedby")).toBeUndefined();
    expect(attr(input(html), "aria-invalid")).toBeUndefined();
  });

  for (const tone of Object.keys(FIELD_TONES) as FieldTone[]) {
    test(`${tone}: placeholder and hint pass AA on ${BACKGROUND[tone]}`, () => {
      const html = render({ tone, placeholder: "e.g. 262 555 0100", hint: "A hint" });
      const placeholders = placeholderColors(html);
      expect(placeholders.length).toBe(1);
      for (const color of placeholders) {
        expect(contrast(color, BACKGROUND[tone])).toBeGreaterThanOrEqual(AA);
      }
      const hint = textColor(elementById(html, "phone-hint").className);
      expect(contrast(hint, BACKGROUND[tone])).toBeGreaterThanOrEqual(AA);
    });
  }
});

// ── The forms that use it ──────────────────────────────────────────────────

const CELL = "(262) 555-0100";
const FORMS: {
  name: string;
  element: ReactElement;
  background: string;
  phoneHint?: string;
}[] = [
  {
    name: "LeadForm",
    element: <LeadForm cell={CELL} />,
    background: "ink",
    phoneHint: "Only if you'd like a text follow-up",
  },
  {
    name: "PropertySignInForm",
    element: <PropertySignInForm propertySlug="521-alta-loma" />,
    background: "ink",
    phoneHint: "For a quick text with the details",
  },
  {
    name: "HomeValueFunnel",
    element: <HomeValueFunnel cell={CELL} />,
    background: "white",
    phoneHint: "Only if you'd like a text follow-up",
  },
  {
    name: "NewsletterSignup compact",
    element: <NewsletterSignup variant="compact" placement="footer" cell={CELL} />,
    background: "white",
  },
  {
    name: "NewsletterSignup card",
    element: <NewsletterSignup variant="card" placement="home" cell={CELL} />,
    background: "white",
  },
];

describe("forms", () => {
  for (const form of FORMS) {
    test(`${form.name}: every placeholder passes AA on ${form.background}`, () => {
      const colors = placeholderColors(renderToStaticMarkup(form.element));
      expect(colors.length).toBeGreaterThan(0);
      for (const color of colors) {
        // Names the failing color in the diff, not just a number.
        expect({ color, passes: contrast(color, form.background) >= AA }).toEqual({
          color,
          passes: true,
        });
      }
    });

    if (!form.phoneHint) continue;
    const phoneHint = form.phoneHint;
    test(`${form.name}: the phone hint stays on screen, not in the placeholder`, () => {
      const html = renderToStaticMarkup(form.element);
      const phone = html.match(/<input[^>]*type="tel"[^>]*>/)?.[0];
      expect(phone).toBeDefined();
      expect(attr(phone!, "placeholder")).toBeUndefined();
      const describedBy = attr(phone!, "aria-describedby");
      expect(describedBy).toBeDefined();
      expect(elementById(html, describedBy!).text).toBe(phoneHint);
      for (const [, placeholder] of html.matchAll(/placeholder="([^"]*)"/g)) {
        expect(placeholder.replace(/&#x27;/g, "'")).not.toBe(phoneHint);
      }
    });
  }

  test("the three lead forms use the shared Field, not a copy of their own", () => {
    for (const file of ["LeadForm", "PropertySignInForm", "HomeValueFunnel"]) {
      const source = readFileSync(join(import.meta.dir, `${file}.tsx`), "utf8");
      expect({ file, local: /(?:function|const)\s+Field\b/.test(source) }).toEqual({
        file,
        local: false,
      });
      expect(source).toContain('from "@/components/Field"');
    }
  });
});
