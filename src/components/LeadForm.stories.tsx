import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, waitFor, within } from "storybook/test";
import { setSearch } from "@/storybook/site-api";
import { CELL, VISITOR, fillAndSubmit, waitForText } from "@/storybook/fixtures";
import { LeadForm } from "./LeadForm";
import raw from "@content/site/forms";
import { load } from "@/content/load";
import { schema } from "@/content/schema/site-forms";

// The form's words, from content/site/forms.ts (T-212).
const copy = load(schema, raw, "site/forms.ts").contact;

/**
 * The homepage contact form, `#contact`, and the form other pages reuse with
 * their own `source`, heading and intro. Posts to `/api/lead`; name, email
 * and the Terms box are required, phone and the River Report box are not.
 *
 * Edge cases: a failed post, and a 200 without `accepted` (the honeypot's
 * answer, when nothing was saved), both keep the visitor's input and show the
 * form's own error, which offers the cell. Neither shows "Got it." (T-217).
 */
const meta = {
  title: "Public/LeadForm",
  component: LeadForm,
  args: { cell: CELL },
} satisfies Meta<typeof LeadForm>;

export default meta;
type Story = StoryObj<typeof meta>;

const fill = {
  fields: { [copy.name]: VISITOR.name, [copy.emailLabel]: VISITOR.email },
  consent: /Terms of Service/,
  submit: copy.send,
};

/** Empty, with "Buy a home" chosen and every consent box unchecked. */
export const Default: Story = {};

/** Send pressed on an empty form: each required field says what it needs. */
export const ValidationErrors: Story = {
  play: async ({ canvasElement }) => {
    await fillAndSubmit(canvasElement, { submit: copy.send });
    await waitForText(canvasElement, "You must agree to continue");
  },
};

/** Sent, and `/api/lead` has not answered yet: the button is disabled. */
export const Submitting: Story = {
  parameters: { leadApi: "pending" },
  play: async ({ canvasElement }) => {
    await fillAndSubmit(canvasElement, fill);
    await waitForText(canvasElement, copy.sending);
  },
};

/** `/api/lead` accepted the lead. The form is replaced by the confirmation. */
export const Success: Story = {
  parameters: { leadApi: "accepted" },
  play: async ({ canvasElement }) => {
    await fillAndSubmit(canvasElement, fill);
    await waitForText(canvasElement, copy.sent.heading);
  },
};

/** `/api/lead` answered 500. The form's own error shows under the button. */
export const SubmitFailed: Story = {
  parameters: { leadApi: "failed" },
  play: async ({ canvasElement }) => {
    await fillAndSubmit(canvasElement, fill);
    await waitFor(() => expect(within(canvasElement).getByRole("alert")).toBeInTheDocument());
  },
};

/**
 * `/api/lead` answered 200 without `accepted`, as it does when the honeypot
 * trips. Nothing was saved, so the form shows its error, not "Got it."
 */
export const NotSaved: Story = {
  parameters: { leadApi: "not-accepted" },
  play: async ({ canvasElement }) => {
    await fillAndSubmit(canvasElement, fill);
    await waitFor(() => expect(within(canvasElement).getByRole("alert")).toBeInTheDocument());
  },
};

/** Arrived with `?intent=sell`, as the homepage's seller links send it. */
export const IntentPrefill: Story = {
  beforeEach: () => setSearch({ intent: "sell" }),
  play: async ({ canvasElement }) => {
    const select = within(canvasElement).getByLabelText(copy.intent);
    await waitFor(() => expect(select).toHaveValue("sell"));
  },
};

/**
 * Arrived with `?address=`, which /home-value forwards here while its own
 * funnel is off. The address becomes the message, so it reaches the lead.
 */
export const AddressPrefill: Story = {
  beforeEach: () => setSearch({ address: VISITOR.address }),
  play: async ({ canvasElement }) => {
    const message = within(canvasElement).getByLabelText(copy.message);
    await waitFor(() =>
      expect(message).toHaveValue(`Home value request for: ${VISITOR.address}`),
    );
  },
};
