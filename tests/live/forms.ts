// How the live lead check fills in and sends each form (T-218), the way a
// visitor would: open the page, wait for it to hydrate, fill in every field
// the form needs, tick the terms box, and press its button. A driver stops at
// the click; its caller reads /api/lead's answer.
//
// tests/e2e/lead-check-rehearsal.spec.ts runs every driver against a local
// dev server with /api/lead answered in the browser, so the QA lanes catch a
// driver a copy or markup change has broken, without anything being sent.

import type { Page } from "@playwright/test";
import signup from "../../content/newsletter/signup";
import propertyTemplate from "../../content/templates/property";
import { homeValue } from "../e2e/copy/buy-home-value-about";
import { fillSlots, forms } from "../e2e/site-copy";
import type { LiveSource } from "./check";

const SAVE = propertyTemplate.saveHome;
const SIGN_IN = propertyTemplate.signIn;
const HOME_VALUE = homeValue.form;

// The River Report card's consent box, found by its label's first sentence,
// as tests/e2e/newsletter-signup.spec.ts finds it.
const RIVER_CONSENT = new RegExp(
  signup.card.consent
    .map((p) => (typeof p === "string" ? p : p.text))
    .join("")
    .split(/[.?!]/)[0]!
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
);

export type DriveContext = {
  stamp: string;
  email: string;
  /** Added to every page's URL: the e2e campaign (src/lib/test-lead.ts). */
  query: string;
  /** A listing that is on the market, for Save this home and the sign in. */
  activeSlug: string | null;
  /** A sold or pending listing, for Get homes like this one. */
  soldSlug: string | null;
};

export const firstName = "E2E";
export const lastName = (stamp: string) => `Check ${stamp}`;

/** The page a source's form is on, or null when the check has none to open. */
export function pageFor(source: LiveSource, ctx: DriveContext): string | null {
  const q = `?${ctx.query}`;
  switch (source) {
    case "contact-form":
      return `/${q}#contact`;
    case "northwoods":
      return `/northwoods${q}#contact`;
    case "home-value":
      return `/home-value${q}`;
    case "listing-alert":
      return `/search/cedarburg-homes-for-sale${q}`;
    case "save-home":
    case "open-house":
      return ctx.activeSlug ? `/property/${ctx.activeSlug}${q}` : null;
    case "similar-homes":
      return ctx.soldSlug ? `/property/${ctx.soldSlug}${q}` : null;
    case "market-report-subscribe":
      return `/${q}`;
  }
}

/**
 * Opens a page and waits for TrackingInit's first effect, which mints the
 * visitor cookie, so the form's handlers are attached. It sends no event: the
 * site tracks nothing from an automated browser (T-241).
 */
async function open(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page
    .waitForFunction(() => document.cookie.includes("anthonystolp_vid="), undefined, { timeout: 20_000 })
    .catch(() => {});
}

/** Fills in and sends one source's form. Throws when its page cannot be opened. */
export async function drive(page: Page, source: LiveSource, ctx: DriveContext): Promise<void> {
  const path = pageFor(source, ctx);
  if (!path) throw new Error(`no page to open for ${source}`);
  await open(page, path);
  const name = `${firstName} ${lastName(ctx.stamp)}`;

  switch (source) {
    case "contact-form":
    case "northwoods": {
      const contact = page.locator("section#contact");
      await contact.scrollIntoViewIfNeeded();
      await contact.getByLabel(forms.contact.name, { exact: true }).fill(name);
      await contact.getByLabel(forms.contact.emailLabel, { exact: true }).fill(ctx.email);
      await contact
        .getByLabel(forms.contact.message)
        .fill(`Live lead check ${ctx.stamp}. A test submission, marked is_test. Nothing to answer.`);
      await contact.getByLabel(/i agree to the/i).check();
      await contact.getByRole("button", { name: forms.contact.send, exact: true }).click();
      return;
    }
    case "home-value": {
      await page.getByLabel(HOME_VALUE.fields.address).fill("100 Test Check Lane, Cedarburg, WI 53012");
      await page.getByLabel(HOME_VALUE.fields.name, { exact: true }).fill(name);
      await page.getByLabel(HOME_VALUE.fields.email, { exact: true }).first().fill(ctx.email);
      await page.getByLabel(HOME_VALUE.fields.timeframe).selectOption("6-12mo");
      await page.getByLabel(/i agree to the terms/i).first().check();
      await page.getByRole("button", { name: HOME_VALUE.buttons.ask }).click();
      return;
    }
    case "listing-alert": {
      const card = page
        .getByRole("region", { name: fillSlots(forms.listingAlert.heading, { town: "Cedarburg" }) })
        .first();
      await card.scrollIntoViewIfNeeded();
      await card.getByLabel(forms.listingAlert.firstName).fill(firstName);
      await card.getByLabel(forms.listingAlert.lastName).fill(lastName(ctx.stamp));
      await card.getByLabel(forms.listingAlert.email, { exact: true }).fill(ctx.email);
      await card.getByLabel(forms.listingAlert.price).selectOption("300k-500k");
      await card.getByLabel(forms.listingAlert.beds).selectOption("3");
      await card.getByLabel(/I agree to the/).check();
      await card
        .getByRole("button", { name: fillSlots(forms.listingAlert.submit, { town: "Cedarburg" }) })
        .click();
      return;
    }
    case "save-home":
    case "similar-homes": {
      const words = source === "save-home" ? SAVE.save : SAVE.similar;
      await page.getByRole("button", { name: words.button }).click();
      await page.getByLabel(SAVE.firstName).last().fill(firstName);
      await page.getByLabel(SAVE.lastName).last().fill(lastName(ctx.stamp));
      await page.locator("main").getByLabel(SAVE.email, { exact: true }).last().fill(ctx.email);
      await page.getByLabel(/I agree to the/).last().check();
      await page.getByRole("button", { name: words.submit, exact: true }).click();
      return;
    }
    case "open-house": {
      const form = page
        .locator("form")
        .filter({ has: page.getByRole("button", { name: SIGN_IN.submit, exact: true }) });
      await form.scrollIntoViewIfNeeded();
      await form.getByLabel(SIGN_IN.name, { exact: true }).fill(name);
      await form.getByLabel(SIGN_IN.email, { exact: true }).fill(ctx.email);
      await form.getByLabel(SIGN_IN.hasAgent).selectOption("no");
      await form.getByLabel(/I agree to the/).check();
      await form.getByRole("button", { name: SIGN_IN.submit, exact: true }).click();
      return;
    }
    case "market-report-subscribe": {
      const card = page.getByRole("region", { name: signup.card.heading, exact: true });
      await card.scrollIntoViewIfNeeded();
      await card.getByLabel(signup.card.email, { exact: true }).fill(ctx.email);
      await card.getByLabel(signup.card.firstName).fill(firstName);
      await card.getByLabel(signup.card.zip).selectOption("53012");
      await card.getByLabel(RIVER_CONSENT).check();
      await card.getByRole("button", { name: signup.card.button }).click();
      return;
    }
  }
}

/** Whether a request is the form's finished post to /api/lead, not a partial capture. */
export function isFinishedLeadPost(url: string, method: string, body: string | null): boolean {
  if (method !== "POST" || new URL(url).pathname !== "/api/lead") return false;
  try {
    return (JSON.parse(body ?? "{}") as { funnelStep?: string }).funnelStep !== "address-only";
  } catch {
    return false;
  }
}
