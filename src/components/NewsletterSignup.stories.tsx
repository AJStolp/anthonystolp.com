import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { userEvent, within } from "storybook/test";
import { CELL, VISITOR, fillAndSubmit, waitForText } from "@/storybook/fixtures";
import raw from "@content/newsletter/signup";
import { load } from "@/content/load";
import { schema } from "@/content/schema/newsletter-signup";
import { NewsletterSignup } from "./NewsletterSignup";

// The words the plays look for are marketing's, in content/newsletter/signup.ts
// (T-210), so they are read from there.
const copy = load(schema, raw, "newsletter/signup.ts");
// A consent box is found by the words its label starts with.
const startsWith = (parts: typeof copy.card.consent) => {
  const first = parts.map((p) => (typeof p === "string" ? p : p.text)).join("").split(/[.?!]/)[0];
  return new RegExp(`^${first.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
};
const CARD_CONSENT = startsWith(copy.card.consent);
const COMPACT_CONSENT = startsWith(copy.compact.consent);

/**
 * The River Report signup. `card` is the full signup on the homepage and
 * /newsletter; `compact` is the one line email row in the footer. Both post
 * to `/api/lead` as `market-report-subscribe`, and nobody is on the list
 * until they click the confirm link in the email that follows.
 *
 * The compact row's label is visually hidden, so its placeholder is the only
 * visible cue. Name and zip are optional and exist on the card only.
 */
const meta = {
  title: "Public/NewsletterSignup",
  component: NewsletterSignup,
  args: { cell: CELL, placement: "storybook", variant: "card" },
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-3xl p-6">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof NewsletterSignup>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The full card: email, optional first name and zip, and the consent box. */
export const Card: Story = {};

/** The footer row: email, the consent box and a Sign up button. */
export const Compact: Story = { args: { variant: "compact" } };

/** The card after a signup. The form gives way to "check your email". */
export const CardSuccess: Story = {
  play: async ({ canvasElement }) => {
    await fillAndSubmit(canvasElement, {
      fields: { [copy.card.email]: VISITOR.email },
      consent: CARD_CONSENT,
      submit: copy.card.button,
    });
    await waitForText(canvasElement, copy.card.sentHeading);
  },
};

/** The card after a signup that picked a zip. */
export const CardSuccessWithZip: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.selectOptions(
      within(canvasElement).getByLabelText(copy.card.zip),
      "Grafton (53024)",
    );
    await fillAndSubmit(canvasElement, {
      fields: { [copy.card.email]: VISITOR.email },
      consent: CARD_CONSENT,
      submit: copy.card.button,
    });
    await waitForText(canvasElement, copy.card.sentHeading);
  },
};

/** The footer row after a signup: one line pointing at the confirm email. */
export const CompactSuccess: Story = {
  args: { variant: "compact" },
  play: async ({ canvasElement }) => {
    await fillAndSubmit(canvasElement, {
      fields: { [copy.compact.email]: VISITOR.email },
      consent: COMPACT_CONSENT,
      submit: copy.compact.button,
    });
    await waitForText(canvasElement, copy.compact.sent);
  },
};

/** Sign up pressed with nothing filled in: the email and consent errors. */
export const ValidationErrors: Story = {
  play: async ({ canvasElement }) => {
    await fillAndSubmit(canvasElement, { submit: copy.card.button });
    await waitForText(canvasElement, copy.errors.consent);
  },
};
