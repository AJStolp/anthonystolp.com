import { test, expect, type Page } from "@playwright/test";
import { RUN_STAMP, testEmail } from "./test-email";
import { forms } from "./site-copy";
import { actAsVisitor } from "./visitor";

// T-217: a form shows success only when /api/lead saved the lead. The
// honeypot's silent 200, which carries no `accepted`, and any error status
// show the form's own neutral error instead, and the visitor keeps what they
// typed. The trap field is hp_ref_x7, which autofill does not know.
//
// /api/lead and /api/track are answered here, so nothing reaches the server:
// no row, no tracking event, no mail.

type Answer = { status: number; body: string };
const ACCEPTED: Answer = {
  status: 200,
  body: '{"ok":true,"leadId":"00000000-0000-0000-0000-000000000000","accepted":true}',
};

async function openContact(page: Page, answer: Answer) {
  const leads: Record<string, unknown>[] = [];
  // A person's browser, so TrackingInit sends its first event (T-241).
  await actAsVisitor(page);
  await page.route("**/api/track", (route) => route.fulfill({ status: 204 }));
  await page.route("**/api/lead", (route) => {
    leads.push(JSON.parse(route.request().postData() ?? "{}"));
    return route.fulfill({ status: answer.status, contentType: "application/json", body: answer.body });
  });
  // TrackingInit's first event is sent from an effect, so once it is sent the
  // page has hydrated and the form's handler is attached.
  const hydrated = page.waitForRequest("**/api/track");
  await page.goto("/#contact");
  await hydrated;
  const contact = page.locator("section#contact");
  await contact.scrollIntoViewIfNeeded();
  return { leads, contact };
}

async function fillAndSend(contact: ReturnType<Page["locator"]>, label: string) {
  await contact.getByLabel(forms.contact.name, { exact: true }).fill(`${RUN_STAMP} Playwright`);
  await contact.getByLabel(forms.contact.emailLabel, { exact: true }).fill(testEmail(label));
  await contact.getByLabel(/i agree to the/i).check();
  await contact.getByRole("button", { name: forms.contact.send, exact: true }).click();
}

test.describe("The contact form shows success only for a saved lead", () => {
  test("the trap field is hp_ref_x7, off screen and out of autofill", async ({ page }) => {
    const { contact } = await openContact(page, ACCEPTED);
    const trap = contact.locator('input[name="hp_ref_x7"]');
    await expect(trap).toHaveCount(1);
    await expect(trap).toHaveAttribute("autocomplete", "off");
    await expect(trap).toHaveAttribute("tabindex", "-1");
    await expect(page.locator('input[name="company"]')).toHaveCount(0);
  });

  test("an accepted lead shows success, sent with an empty trap", async ({ page }) => {
    const { leads, contact } = await openContact(page, ACCEPTED);
    await fillAndSend(contact, "saved");
    await expect(contact.getByRole("heading", { name: forms.contact.sent.heading })).toBeVisible({
      timeout: 15_000,
    });
    expect(leads).toHaveLength(1);
    expect(leads[0]).toMatchObject({ source: "contact-form", email: testEmail("saved"), hp_ref_x7: "" });
    expect(leads[0]).not.toHaveProperty("hp_company");
  });

  test("a filled trap gets the honeypot's 200 and shows the error, not success", async ({ page }) => {
    const { leads, contact } = await openContact(page, { status: 200, body: '{"ok":true}' });
    await contact.locator('input[name="hp_ref_x7"]').fill("Acme Widgets", { force: true });
    await fillAndSend(contact, "trap");
    await expect(contact.getByRole("alert")).toHaveText(forms.contact.failed, { timeout: 15_000 });
    await expect(contact.getByRole("heading", { name: forms.contact.sent.heading })).toHaveCount(0);
    await expect(contact.getByLabel(forms.contact.emailLabel, { exact: true })).toHaveValue(testEmail("trap"));
    expect(leads).toHaveLength(1);
    expect(leads[0]).toMatchObject({ hp_ref_x7: "Acme Widgets" });
  });

  test("an error status shows the same neutral error, not the server's words", async ({ page }) => {
    const { contact } = await openContact(page, {
      status: 429,
      body: '{"error":"Too many requests. Please try again in a minute."}',
    });
    await fillAndSend(contact, "limited");
    await expect(contact.getByRole("alert")).toHaveText(forms.contact.failed, { timeout: 15_000 });
    await expect(contact.getByRole("heading", { name: forms.contact.sent.heading })).toHaveCount(0);
  });
});
