import { describe, expect, mock, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as realNavigation from "next/dist/client/components/navigation";
import { Field, FIELD_TONES, Select, type FieldTone } from "./Field";
import formsRaw from "@content/site/forms";
import homeValueRaw from "@content/pages/home-value";
import propertyRaw from "@content/templates/property";
import { load } from "@/content/load";
import { schema as formsSchema } from "@/content/schema/site-forms";
import { schema as homeValueSchema } from "@/content/schema/home-value";
import { schema as propertySchema } from "@/content/schema/template-property";

// HomeValueFunnel reads ?address= through useSearchParams, which needs the
// Next router outside of a test. An empty query is the plain /home-value load.
// The rest of the module stays real: Bun keeps this mock for every test file
// after this one, tests/unit/stories.test.tsx renders usePathname, and the
// property page there imports notFound.
mock.module("next/navigation", () => ({
  ...realNavigation,
  useSearchParams: () => new URLSearchParams(),
}));
const { LeadForm } = await import("./LeadForm");
const { PropertySignInForm } = await import("./PropertySignInForm");
const { HomeValueFunnel } = await import("./HomeValueFunnel");
const { NewsletterSignup } = await import("./NewsletterSignup");
const { NicheCTA } = await import("./NicheCTA");
const { ListingAlertCard } = await import("./ListingAlertCard");
const { ALERT_TOWNS } = await import("@/lib/alert-towns");
// The signup's zip label is marketing's copy, in content/newsletter/signup.ts (T-210).
const signupZipLabel = (await import("@content/newsletter/signup")).default.card.zip;
// The contact form's and the listing alert card's words are in content/site/forms.ts
// (T-212), and the open house sign in's in content/templates/property.ts (T-220).
const forms = load(formsSchema, formsRaw, "site/forms.ts");
const signIn = load(propertySchema, propertyRaw, "templates/property.ts").signIn;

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

  test("T-167's leftovers measure as that ticket reported, under AA", () => {
    expect(contrast("ink/55", "white")).toBeCloseTo(3.85, 1);
    expect(contrast("ink/40", "white")).toBeCloseTo(2.5, 1);
    expect(contrast("ink/55", "white")).toBeLessThan(AA);
    expect(contrast("ink/40", "white")).toBeLessThan(AA);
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
    const html = render({ hint: forms.contact.phoneHint });
    expect(attr(input(html), "aria-describedby")).toBe("phone-hint");
    expect(elementById(html, "phone-hint").text).toBe(forms.contact.phoneHint);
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
// The home value form's words are in content/pages/home-value.ts (T-211).
const homeValueForm = load(homeValueSchema, homeValueRaw, "pages/home-value.ts").form;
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
    phoneHint: forms.contact.phoneHint,
  },
  {
    name: "PropertySignInForm",
    element: <PropertySignInForm propertySlug="521-alta-loma" />,
    background: "ink",
    phoneHint: signIn.phoneHint,
  },
  {
    name: "HomeValueFunnel",
    element: <HomeValueFunnel cell={CELL} copy={homeValueForm} />,
    background: "white",
    phoneHint: homeValueForm.fields.phoneHint,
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
  // A seller /search/[slug] page: the placeholder is the address field's only
  // visible cue, its label being sr-only (T-167).
  {
    name: "NicheCTA sell",
    element: <NicheCTA intent="sell" slug="mequon-homes" town="Mequon" />,
    background: "white",
  },
  {
    name: "ListingAlertCard",
    element: <ListingAlertCard town="Ozaukee County" towns={ALERT_TOWNS} />,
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

// ── The shared Select (T-158) ──────────────────────────────────────────────

// WCAG 2.2 AA 1.4.11: a graphic needed to understand a control, as the chevron
// is the only sign this line of text is a dropdown, needs 3:1.
const NON_TEXT_AA = 3;

type Dropdown = { select: string; className: string; chevron: string | undefined };

// The select's opening tag, and the element drawn straight after it closes.
function dropdowns(html: string): Dropdown[] {
  return [...html.matchAll(/(<select[^>]*>)[\s\S]*?<\/select>(<svg[^>]*>)?/g)].map(
    (m) => ({ select: m[1], className: attr(m[1], "class") ?? "", chevron: m[2] }),
  );
}

function classes(className: string): string[] {
  return className.split(/\s+/).filter(Boolean);
}

// What makes it read as a dropdown, checked the same way on Select alone and
// on each form, so a form that drops back to a bare <select> fails here.
function expectChevron(dropdown: Dropdown) {
  expect(dropdown.chevron).toBeDefined();
  expect(attr(dropdown.chevron!, "aria-hidden")).toBe("true");
  expect(attr(dropdown.chevron!, "class")).toContain("pointer-events-none");
  const own = classes(dropdown.className);
  // Without appearance-none the browser draws its own arrow beside this one.
  expect(own).toContain("appearance-none");
  // Right padding keeps a long option clear of the chevron.
  expect(own.some((c) => /^pr-\d+$/.test(c))).toBe(true);
  // A top margin moves the select down but not the chevron, which is
  // centered on the wrapper: space above belongs on the label.
  expect(own.filter((c) => /^(?:mt|my|m)-/.test(c))).toEqual([]);
}

describe("Select", () => {
  const render = (tone: FieldTone = "dark", className = "py-3 text-lg") =>
    renderToStaticMarkup(
      <Select tone={tone} id="intent" name="intent" defaultValue="sell" className={className}>
        <option value="buy">Buy a home</option>
        <option value="sell">Sell my home</option>
      </Select>,
    );

  test("draws an aria-hidden chevron after the select, with room for it", () => {
    const found = dropdowns(render());
    expect(found.length).toBe(1);
    expectChevron(found[0]);
  });

  test("passes its attributes, options and the caller's classes to the select", () => {
    const html = render();
    const [{ select, className }] = dropdowns(html);
    expect(attr(select, "id")).toBe("intent");
    expect(attr(select, "name")).toBe("intent");
    expect(classes(className)).toEqual(expect.arrayContaining(["py-3", "text-lg"]));
    expect(html).toContain('<option value="sell" selected="">Sell my home</option>');
  });

  test("a caller's top margin is caught", () => {
    const [found] = dropdowns(render("dark", "mt-3 py-3"));
    expect(() => expectChevron(found)).toThrow();
  });

  for (const tone of Object.keys(FIELD_TONES) as FieldTone[]) {
    test(`${tone}: the chevron is at least 3:1 on ${BACKGROUND[tone]}`, () => {
      const [{ chevron }] = dropdowns(render(tone));
      const color = textColor(attr(chevron!, "class")!);
      expect(color).toBe(FIELD_TONES[tone].chevron.replace(/^text-/, ""));
      expect(contrast(color, BACKGROUND[tone])).toBeGreaterThanOrEqual(NON_TEXT_AA);
    });
  }

  test("a faint chevron fails the 3:1 check", () => {
    expect(contrast("white/20", "ink")).toBeLessThan(NON_TEXT_AA);
    expect(contrast("ink/20", "white")).toBeLessThan(NON_TEXT_AA);
  });
});

// The two shared forms' labels, as React writes them into the markup.
const asHtml = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");

describe("forms with a dropdown", () => {
  // `labels` lists each select's label in page order.
  const DROPDOWN_FORMS = [
    { name: "LeadForm", file: "LeadForm", element: <LeadForm cell={CELL} />, labels: [asHtml(forms.contact.intent)] },
    {
      name: "NewsletterSignup card",
      file: "NewsletterSignupForm",
      element: <NewsletterSignup variant="card" placement="home" cell={CELL} />,
      labels: [signupZipLabel],
    },
    {
      name: "ListingAlertCard",
      file: "ListingAlertCard",
      element: <ListingAlertCard town="Ozaukee County" towns={ALERT_TOWNS} />,
      labels: [forms.listingAlert.town, forms.listingAlert.price, forms.listingAlert.beds].map(asHtml),
    },
  ];

  for (const form of DROPDOWN_FORMS) {
    test(`${form.name}: each select shows a chevron and is labeled`, () => {
      const html = renderToStaticMarkup(form.element);
      const found = dropdowns(html);
      expect(found.length).toBe(form.labels.length);
      const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      found.forEach((dropdown, i) => {
        expectChevron(dropdown);
        const id = attr(dropdown.select, "id");
        expect(id).toBeDefined();
        expect(html).toMatch(
          new RegExp(`for="${escape(id!)}"[^>]*>${escape(form.labels[i])}</label>`),
        );
      });
    });

    test(`${form.name}: uses the shared Select, not a bare <select>`, () => {
      const source = readFileSync(join(import.meta.dir, `${form.file}.tsx`), "utf8");
      expect({ file: form.file, bare: /<select\b/.test(source) }).toEqual({
        file: form.file,
        bare: false,
      });
      expect(source).toMatch(/import \{[^}]*\bSelect\b[^}]*\} from "@\/components\/Field"/);
    });
  }
});
