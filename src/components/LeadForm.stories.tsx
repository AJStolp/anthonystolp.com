import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, waitFor, within } from "storybook/test";
import { setSearch } from "@/storybook/site-api";
import { CELL, VISITOR, fillAndSubmit, waitForText } from "@/storybook/fixtures";
import { LeadForm } from "./LeadForm";

/**
 * The homepage contact form, `#contact`, and the form other pages reuse with
 * their own `source`, heading and intro. Posts to `/api/lead`; name, email
 * and the Terms box are required, phone and the River Report box are not.
 *
 * Edge cases: a 200 without `accepted` (the honeypot's answer) still shows
 * "Got it." but fires no conversion, and a failed post keeps the visitor's
 * input and offers the cell instead.
 */
const meta = {
  title: "Public/LeadForm",
  component: LeadForm,
  args: { cell: CELL },
} satisfies Meta<typeof LeadForm>;

export default meta;
type Story = StoryObj<typeof meta>;

const fill = {
  fields: { Name: VISITOR.name, Email: VISITOR.email },
  consent: /Terms of Service/,
  submit: "Send",
};

/** Empty, with "Buy a home" chosen and every consent box unchecked. */
export const Default: Story = {};

/** Send pressed on an empty form: each required field says what it needs. */
export const ValidationErrors: Story = {
  play: async ({ canvasElement }) => {
    await fillAndSubmit(canvasElement, { submit: "Send" });
    await waitForText(canvasElement, "You must agree to continue");
  },
};

/** Sent, and `/api/lead` has not answered yet: the button is disabled. */
export const Submitting: Story = {
  parameters: { leadApi: "pending" },
  play: async ({ canvasElement }) => {
    await fillAndSubmit(canvasElement, fill);
    await waitForText(canvasElement, "Sending…");
  },
};

/** `/api/lead` accepted the lead. The form is replaced by the confirmation. */
export const Success: Story = {
  parameters: { leadApi: "accepted" },
  play: async ({ canvasElement }) => {
    await fillAndSubmit(canvasElement, fill);
    await waitForText(canvasElement, "Got it.");
  },
};

/** `/api/lead` answered 500. The server's message shows under the button. */
export const SubmitFailed: Story = {
  parameters: { leadApi: "failed" },
  play: async ({ canvasElement }) => {
    await fillAndSubmit(canvasElement, fill);
    await waitFor(() => expect(within(canvasElement).getByRole("alert")).toBeInTheDocument());
  },
};

/** Arrived with `?intent=sell`, as the homepage's seller links send it. */
export const IntentPrefill: Story = {
  beforeEach: () => setSearch({ intent: "sell" }),
  play: async ({ canvasElement }) => {
    const select = within(canvasElement).getByLabelText("I'm looking to");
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
    const message = within(canvasElement).getByLabelText("Anything else?");
    await waitFor(() =>
      expect(message).toHaveValue(`Home value request for: ${VISITOR.address}`),
    );
  },
};
