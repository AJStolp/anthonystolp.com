import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import raw from "@content/pages/home-value";
import { load } from "@/content/load";
import { handOffAddress } from "@/lib/address-handoff";
import { schema } from "@/content/schema/home-value";
import { CELL, VISITOR, fillAndSubmit, waitForText } from "@/storybook/fixtures";
import { HomeValueFunnel } from "./HomeValueFunnel";

// The form's words, as /home-value passes them (T-211). The stories find
// fields and buttons by these, so a copy change cannot break one.
const { form } = load(schema, raw, "pages/home-value.ts");
/** Text that contains these words, wherever they sit in their element. */
const contains = (words: string) => new RegExp(words.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));

/**
 * The /home-value funnel as it ships today, with `BNDRYIQ_LIVE = false` in
 * `src/lib/home-value.ts`: no bndryiq frame and no instant estimate. The
 * form asks for the address itself, and Anthony emails a range within 24
 * hours. When the flag turns on, the frame and a second "talk to Anthony"
 * step replace this form, and these stories will need a live variant.
 */
const meta = {
  title: "Public/HomeValueFunnel",
  component: HomeValueFunnel,
  args: { cell: CELL, copy: form },
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-2xl p-6">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof HomeValueFunnel>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Straight to /home-value: the address field starts empty. */
export const Default: Story = {};

/**
 * From a town page's address box, which hands the address over in
 * sessionStorage rather than the URL (T-250): the field arrives filled.
 */
export const AddressPrefilled: Story = {
  beforeEach: () => {
    handOffAddress(VISITOR.address);
  },
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(within(canvasElement).getByLabelText(form.fields.address)).toHaveValue(VISITOR.address),
    );
  },
};

/** Asked with nothing filled in: each required field says what it needs. */
export const ValidationErrors: Story = {
  play: async ({ canvasElement }) => {
    await fillAndSubmit(canvasElement, { submit: form.buttons.ask });
    await waitForText(canvasElement, "Add the address so I can pull the right sales.");
  },
};

/** Sent: "Got it. Check your inbox." with the address the seller gave. */
export const Submitted: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.selectOptions(
      within(canvasElement).getByLabelText(form.fields.timeframe),
      "3-6mo",
    );
    await fillAndSubmit(canvasElement, {
      fields: {
        [form.fields.address]: VISITOR.address,
        [form.fields.name]: VISITOR.name,
        [form.fields.email]: VISITOR.email,
      },
      consent: /Terms of Service/,
      submit: form.buttons.ask,
    });
    await waitForText(canvasElement, contains(form.done.heading.at(-1)!));
  },
};
