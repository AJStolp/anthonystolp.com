import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { userEvent, within } from "storybook/test";
import { CELL, VISITOR, fillAndSubmit, waitForText } from "@/storybook/fixtures";
import { NewsletterSignup } from "./NewsletterSignup";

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
      fields: { Email: VISITOR.email },
      consent: /Terms/,
      submit: /Send me The River Report/,
    });
    await waitForText(canvasElement, "Almost done. Check your email.");
  },
};

/** The card after a signup that picked a zip. */
export const CardSuccessWithZip: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.selectOptions(
      within(canvasElement).getByLabelText("Your zip (optional)"),
      "Grafton (53024)",
    );
    await fillAndSubmit(canvasElement, {
      fields: { Email: VISITOR.email },
      consent: /Terms/,
      submit: /Send me The River Report/,
    });
    await waitForText(canvasElement, "Almost done. Check your email.");
  },
};

/** The footer row after a signup: one line pointing at the confirm email. */
export const CompactSuccess: Story = {
  args: { variant: "compact" },
  play: async ({ canvasElement }) => {
    await fillAndSubmit(canvasElement, {
      fields: { Email: VISITOR.email },
      consent: /Terms/,
      submit: "Sign up",
    });
    await waitForText(canvasElement, "Check your email for a confirm link.");
  },
};

/** Sign up pressed with nothing filled in: the email and consent errors. */
export const ValidationErrors: Story = {
  play: async ({ canvasElement }) => {
    await fillAndSubmit(canvasElement, { submit: /Send me The River Report/ });
    await waitForText(canvasElement, "Check the box so I know it's OK to email you.");
  },
};
