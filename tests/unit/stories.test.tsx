import { bunFetch } from "./stories-dom";
import { afterAll, describe, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";
import {
  composeStories,
  composeStory,
  setProjectAnnotations,
  type Decorator,
} from "@storybook/react";
import { within } from "storybook/test";
import {
  PathnameContext,
  SearchParamsContext,
} from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import * as realNavigation from "next/dist/client/components/navigation";
import preview from "../../.storybook/preview";
import { FAILED_MESSAGE, leadPosts } from "../../src/storybook/site-api";
import { CELL, SOLD_LISTING, VISITOR } from "../../src/storybook/fixtures";
import { REQUIRED_STORIES } from "../../src/storybook/required-stories";
import chromeRaw from "../../content/site/chrome";
import formsRaw from "../../content/site/forms";
import homeRaw from "../../content/pages/home";
import homeValueRaw from "../../content/pages/home-value";
import propertyRaw from "../../content/templates/property";
import rawSignup from "../../content/newsletter/signup";
import { load } from "../../src/content/load";
import { fillSlots } from "../../src/content/slots";
import { schema as chromeSchema } from "../../src/content/schema/site-chrome";
import { schema as formsSchema } from "../../src/content/schema/site-forms";
import { schema as homeSchema } from "../../src/content/schema/home";
import { schema as homeValueSchema } from "../../src/content/schema/home-value";
import { schema as propertySchema } from "../../src/content/schema/template-property";
import { schema as signupSchema } from "../../src/content/schema/newsletter-signup";
// The words these stories show are marketing's, in content/ (T-212), so each
// check reads its expected words from there: a copy change must not fail it.
const chrome = load(chromeSchema, chromeRaw, "site/chrome.ts");
const forms = load(formsSchema, formsRaw, "site/forms.ts");
const hero = load(homeSchema, homeRaw, "pages/home.ts").hero;
// The listing template's sign in and save forms are in content/templates/property.ts (T-220).
const property = load(propertySchema, propertyRaw, "templates/property.ts");
// src/components/Field.test.tsx replaces next/navigation's useSearchParams with
// one that always returns an empty query, and Bun keeps a module mock for the
// rest of the run. HomeValueFunnel's AddressPrefilled story needs the real one,
// which reads the router context below, so the real module is put back before
// any story loads. That is why the stories are imported here, not at the top.
mock.module("next/navigation", () => ({ ...realNavigation }));
const footerStories = await import("../../src/components/Footer.stories");
const heroStories = await import("../../src/components/Hero.stories");
const homeValueStories = await import("../../src/components/HomeValueFunnel.stories");
const leadFormStories = await import("../../src/components/LeadForm.stories");
const listingAlertStories = await import("../../src/components/ListingAlertCard.stories");
const mobileBarStories = await import("../../src/components/MobileContactBar.stories");
const navStories = await import("../../src/components/Nav.stories");
const newsletterStories = await import("../../src/components/NewsletterSignup.stories");
const signInStories = await import("../../src/components/PropertySignInForm.stories");
const publicShellStories = await import("../../src/components/PublicShell.stories");
const saveHomeStories = await import("../../src/components/SaveHomeForm.stories");

// The River Report signup's words are marketing's, in content/newsletter/signup.ts
// (T-210), so its checks read them from there.
const signup = load(signupSchema, rawSignup, "newsletter/signup.ts");

// T-154. Every story is run the way Storybook runs it: the project's preview
// (its fetch stub included), the story's args and decorators, its beforeEach,
// then its play function. Each story then has a check on what it left on the
// screen, so a story that stops reaching its state fails here and not only
// in somebody's browser.
//
// In Storybook, nextjs-vite puts every story inside Next's app router
// contexts, built from `parameters.nextjs.navigation`. Its own decorator
// needs Vite to load, so this one does the same for the two contexts these
// components read: usePathname and useSearchParams.
type Navigation = { pathname?: string; query?: Record<string, string> };
const nextNavigation: Decorator = (Story, { parameters }) => {
  const nav: Navigation = parameters.nextjs?.navigation ?? {};
  return (
    <PathnameContext.Provider value={nav.pathname ?? "/"}>
      <SearchParamsContext.Provider value={new URLSearchParams(nav.query ?? {})}>
        <Story />
      </SearchParamsContext.Provider>
    </PathnameContext.Provider>
  );
};
setProjectAnnotations([preview, { decorators: [nextNavigation] }]);

type Check = (canvas: HTMLElement) => void;
type Suite = { title: string; stories: Record<string, { run: (ctx?: object) => Promise<void> }>; checks: Record<string, Check> };

const q = within;
const doc = () => document;
/**
 * An element as its markup, or null. Elements reach expect() only this way:
 * a failing toBe or toBeNull on a happy-dom node makes Bun print the node,
 * which walks the whole window, and Bun runs out of memory and crashes
 * instead of reporting the failure.
 */
const markup = (node: Element | null | undefined) => node?.outerHTML ?? null;
/** The body of the only post to /api/lead this story made. */
function onlyLead(): Record<string, unknown> {
  const posts = leadPosts();
  expect(posts).toHaveLength(1);
  return posts[0] as Record<string, unknown>;
}
function noLead() {
  expect(leadPosts()).toHaveLength(0);
}

// The home value form's words are marketing's, in content/pages/home-value.ts
// (T-211), so its checks find fields and buttons by them.
const homeValueForm = load(homeValueSchema, homeValueRaw, "pages/home-value.ts").form;

const SUITES: Suite[] = [
  {
    title: navStories.default.title,
    stories: composeStories(navStories),
    checks: {
      Default: (el) => {
        expect(el.querySelector("header")!.className).not.toContain("backdrop-blur-md");
        expect(q(el).getByRole("button", { name: chrome.nav.openMenu }).getAttribute("aria-expanded")).toBe("false");
      },
      Scrolled: (el) => {
        const header = el.querySelector("header")!;
        expect(header.className).toContain("backdrop-blur-md");
        expect(header.className).not.toContain("-translate-y-full");
      },
      MobileClosed: (el) => {
        expect(q(el).getByRole("button", { name: chrome.nav.openMenu }).getAttribute("aria-expanded")).toBe("false");
        expect(el.querySelector("#mobile-nav")!.hasAttribute("hidden")).toBe(true);
      },
      MobileOpen: (el) => {
        expect(q(el).getByRole("button", { name: chrome.nav.closeMenu }).getAttribute("aria-expanded")).toBe("true");
        expect(el.querySelector("#mobile-nav")!.hasAttribute("hidden")).toBe(false);
        // Focus moves to the menu's first link.
        expect(doc().activeElement?.textContent).toBe(chrome.nav.links[0].text);
      },
    },
  },
  {
    title: leadFormStories.default.title,
    stories: composeStories(leadFormStories),
    checks: {
      Default: (el) => {
        expect((q(el).getByLabelText(forms.contact.intent) as HTMLSelectElement).value).toBe("buy");
        expect(q(el).getByRole("button", { name: forms.contact.send })).toBeTruthy();
        noLead();
      },
      ValidationErrors: (el) => {
        expect(q(el).getByText("Required")).toBeTruthy();
        expect(q(el).getByText("Valid email required")).toBeTruthy();
        expect(q(el).getByText("You must agree to continue")).toBeTruthy();
        noLead();
      },
      Submitting: (el) => {
        const button = q(el).getByRole("button", { name: forms.contact.sending }) as HTMLButtonElement;
        expect(button.disabled).toBe(true);
        expect(onlyLead()).toMatchObject({ email: VISITOR.email, source: "contact-form", termsConsent: true });
      },
      Success: (el) => {
        expect(q(el).getByRole("status").textContent).toContain(forms.contact.sent.heading);
        expect(markup(el.querySelector("form"))).toBeNull();
        expect(onlyLead()).toMatchObject({ name: VISITOR.name, email: VISITOR.email });
      },
      SubmitFailed: (el) => {
        expect(q(el).getByRole("alert").textContent).toBe(FAILED_MESSAGE);
        expect((q(el).getByLabelText(forms.contact.emailLabel) as HTMLInputElement).value).toBe(VISITOR.email);
        expect(onlyLead()).toMatchObject({ email: VISITOR.email });
      },
      IntentPrefill: (el) => {
        expect((q(el).getByLabelText(forms.contact.intent) as HTMLSelectElement).value).toBe("sell");
      },
      AddressPrefill: (el) => {
        expect((q(el).getByLabelText(forms.contact.message) as HTMLTextAreaElement).value).toBe(
          `Home value request for: ${VISITOR.address}`,
        );
      },
    },
  },
  {
    title: newsletterStories.default.title,
    stories: composeStories(newsletterStories),
    checks: {
      Card: (el) => {
        expect(q(el).getByRole("heading", { name: signup.card.heading })).toBeTruthy();
        const zip = q(el).getByLabelText(signup.card.zip) as HTMLSelectElement;
        expect([...zip.options].map((o) => [o.value, o.textContent])).toEqual([
          ["", signup.card.zipPlaceholder],
          ["53012", "Cedarburg (53012)"],
          ["53024", "Grafton (53024)"],
        ]);
        expect(q(el).getByLabelText(signup.card.firstName)).toBeTruthy();
        expect(el.textContent).toContain(signup.card.intro);
        expect(el.textContent).not.toMatch(/[–—]/);
      },
      Compact: (el) => {
        expect(markup(q(el).queryByLabelText(signup.card.zip))).toBeNull();
        expect(markup(el.querySelector("select"))).toBeNull();
        expect(q(el).getByLabelText(signup.compact.email).getAttribute("placeholder")).toBe(signup.compact.placeholder);
        expect(q(el).getByRole("button", { name: signup.compact.button })).toBeTruthy();
      },
      CardSuccess: (el) => {
        expect(q(el).getByText(signup.card.sentHeading)).toBeTruthy();
        expect(el.textContent).toContain(`${signup.card.sentBefore}${VISITOR.email}${signup.card.sentAfter}`);
        expect(markup(el.querySelector("form"))).toBeNull();
        expect(onlyLead()).toMatchObject({ source: "market-report-subscribe", email: VISITOR.email });
        expect(onlyLead()).not.toHaveProperty("postalCode");
      },
      CardSuccessWithZip: (el) => {
        expect(q(el).getByText(signup.card.sentHeading)).toBeTruthy();
        expect(onlyLead()).toMatchObject({
          source: "market-report-subscribe",
          email: VISITOR.email,
          postalCode: "53024",
        });
      },
      CompactSuccess: (el) => {
        expect(q(el).getByText(signup.compact.sent)).toBeTruthy();
        expect(markup(el.querySelector("form"))).toBeNull();
        expect(onlyLead()).toMatchObject({ source: "market-report-subscribe" });
        expect(onlyLead()).not.toHaveProperty("postalCode");
      },
      ValidationErrors: (el) => {
        expect(q(el).getByText(signup.errors.email)).toBeTruthy();
        expect(q(el).getByText(signup.errors.consent)).toBeTruthy();
        noLead();
      },
    },
  },
  {
    title: heroStories.default.title,
    stories: composeStories(heroStories),
    checks: {
      WithFeaturedListing: (el) => {
        const card = el.querySelector(`a[href="/property/${SOLD_LISTING.slug}"]`);
        expect(card?.textContent).toContain(`${hero.featured.sold} in Cedarburg`);
        expect(card?.textContent).toContain(SOLD_LISTING.address);
        expect(markup(el.querySelector('img[src*="hero-wisco"]'))).toBeNull();
      },
      Fallback: (el) => {
        const img = el.querySelector('img[src*="hero-wisco"]');
        expect(img?.getAttribute("alt")).toBe(hero.fallbackAlt);
        expect(markup(el.querySelector('a[href^="/property/"]'))).toBeNull();
      },
    },
  },
  {
    title: listingAlertStories.default.title,
    stories: composeStories(listingAlertStories),
    checks: {
      Default: (el) => {
        expect(q(el).getByRole("heading", { name: fillSlots(forms.listingAlert.heading, { town: "Cedarburg" }) })).toBeTruthy();
        expect(markup(q(el).queryByLabelText(forms.listingAlert.town))).toBeNull();
      },
      WithTownPicker: (el) => {
        const town = q(el).getByLabelText(forms.listingAlert.town) as HTMLSelectElement;
        expect([...town.options].map((o) => o.value)).toEqual(["", "Cedarburg", "Grafton", "Mequon"]);
        expect(q(el).getByRole("heading", { name: fillSlots(forms.listingAlert.heading, { town: "Ozaukee County" }) })).toBeTruthy();
      },
      Success: (el) => {
        expect(q(el).getByRole("status").textContent).toBe(fillSlots(forms.listingAlert.done, { town: "Cedarburg" }));
        expect(markup(el.querySelector("form"))).toBeNull();
        expect(onlyLead()).toMatchObject({ source: "listing-alert", town: "Cedarburg", email: VISITOR.email });
      },
    },
  },
  {
    title: signInStories.default.title,
    stories: composeStories(signInStories),
    checks: {
      Default: (el) => {
        expect((q(el).getByLabelText(property.signIn.hasAgent) as HTMLSelectElement).value).toBe("no");
        expect(q(el).getByRole("button", { name: property.signIn.submit })).toBeTruthy();
      },
      Success: (el) => {
        expect(q(el).getByRole("status").textContent).toContain(property.signIn.done.heading);
        expect(onlyLead()).toMatchObject({ source: "open-house", propertySlug: SOLD_LISTING.slug });
      },
    },
  },
  {
    title: saveHomeStories.default.title,
    stories: composeStories(saveHomeStories),
    checks: {
      Default: (el) => {
        const button = q(el).getByRole("button", { name: property.saveHome.save.button });
        expect(button.getAttribute("aria-expanded")).toBe("false");
        expect(el.querySelector(`#${CSS.escape(button.getAttribute("aria-controls")!)}`)!.hasAttribute("hidden")).toBe(true);
      },
      Similar: (el) => {
        expect(q(el).getByRole("button", { name: property.saveHome.similar.button })).toBeTruthy();
      },
      Open: (el) => {
        const button = q(el).getByRole("button", { name: property.saveHome.save.button });
        expect(button.getAttribute("aria-expanded")).toBe("true");
        expect(el.querySelector(`#${CSS.escape(button.getAttribute("aria-controls")!)}`)!.hasAttribute("hidden")).toBe(false);
        expect(markup(doc().activeElement)).toBe(markup(q(el).getByLabelText(property.saveHome.firstName)));
      },
      Saved: (el) => {
        expect(q(el).getByRole("status").textContent).toBe(property.saveHome.save.done);
        expect(onlyLead()).toMatchObject({ source: "save-home", email: VISITOR.email });
      },
    },
  },
  {
    title: homeValueStories.default.title,
    stories: composeStories(homeValueStories),
    checks: {
      Default: (el) => {
        expect((q(el).getByLabelText(homeValueForm.fields.address) as HTMLInputElement).value).toBe("");
        expect(markup(el.querySelector("iframe"))).toBeNull();
        expect(q(el).getByRole("button", { name: homeValueForm.buttons.ask })).toBeTruthy();
      },
      AddressPrefilled: (el) => {
        expect((q(el).getByLabelText(homeValueForm.fields.address) as HTMLInputElement).value).toBe(VISITOR.address);
      },
      ValidationErrors: (el) => {
        expect(q(el).getByText("Add the address so I can pull the right sales.")).toBeTruthy();
        expect(q(el).getByText("Pick a timeframe so I know how soon to reach out.")).toBeTruthy();
        noLead();
      },
      Submitted: (el) => {
        const status = q(el).getByRole("status");
        for (const line of homeValueForm.done.heading) expect(status.textContent).toContain(line);
        expect(status.textContent).toContain(VISITOR.address);
        expect(onlyLead()).toMatchObject({
          source: "home-value",
          intent: "sell",
          address: VISITOR.address,
          timeframe: "3-6mo",
        });
      },
    },
  },
  {
    title: mobileBarStories.default.title,
    stories: composeStories(mobileBarStories),
    checks: {
      Default: (el) => {
        const bar = q(el).getByRole("navigation", { name: chrome.contactBar.label });
        expect(q(bar).getByRole("link", { name: chrome.contactBar.callLabel }).getAttribute("href")).toStartWith("tel:");
        expect(q(bar).getByRole("link", { name: chrome.contactBar.textLabel }).getAttribute("href")).toStartWith("sms:");
      },
      HiddenOnAdmin: (el) => {
        expect(el.innerHTML).toBe("");
      },
    },
  },
  {
    title: footerStories.default.title,
    stories: composeStories(footerStories),
    checks: {
      Default: (el) => {
        const footer = el.querySelector("footer")!;
        expect(footer.textContent).toContain(chrome.footer.wordmark);
        expect(footer.textContent).toContain(CELL);
        expect(q(footer).getByRole("button", { name: signup.compact.button })).toBeTruthy();
      },
    },
  },
  {
    title: publicShellStories.default.title,
    stories: composeStories(publicShellStories),
    checks: {
      Default: (el) => {
        expect(el.firstElementChild?.outerHTML).toStartWith('<a href="#main" class="skip-link">');
        expect(el.querySelector("main#main")?.textContent).toContain("Page content");
        expect(el.querySelector("header")).toBeTruthy();
        expect(el.querySelector("footer")).toBeTruthy();
      },
      SkipLinkFocused: (el) => {
        expect(markup(doc().activeElement)).toBe(markup(el.querySelector('a[href="#main"]')));
      },
    },
  },
];

// The last story's cleanups (the fetch stub, the mounted root) run at the start
// of the next one, so one empty story is run to flush them before the DOM goes.
afterAll(async () => {
  await composeStory({ render: () => <></> }, { title: "Teardown" }).run();
  GlobalRegistrator.unregister();
  globalThis.fetch = bunFetch;
});

test("every component T-154 names has a stories file with its required stories", () => {
  const byTitle = Object.fromEntries(SUITES.map((s) => [s.title, Object.keys(s.stories)]));
  for (const [title, required] of Object.entries(REQUIRED_STORIES)) {
    expect({ title, stories: byTitle[title] ?? [] }).toEqual({
      title,
      stories: expect.arrayContaining([...required]),
    });
  }
});

for (const suite of SUITES) {
  describe(suite.title, () => {
    test("every story has a check, and every check a story", () => {
      expect(Object.keys(suite.stories).sort()).toEqual(Object.keys(suite.checks).sort());
    });

    for (const [name, story] of Object.entries(suite.stories)) {
      test(name, async () => {
        const canvasElement = document.createElement("div");
        document.body.appendChild(canvasElement);
        try {
          await story.run({ canvasElement });
          suite.checks[name]!(canvasElement);
        } finally {
          canvasElement.remove();
        }
      });
    }
  });
}
