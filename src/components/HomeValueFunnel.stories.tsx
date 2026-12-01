import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { userEvent, within } from "storybook/test";
import { CELL, VISITOR, fillAndSubmit, waitForText } from "@/storybook/fixtures";
import { HomeValueFunnel } from "./HomeValueFunnel";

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
  args: { cell: CELL },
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

/** From a city page's address box, `?address=`: the field arrives filled. */
export const AddressPrefilled: Story = {
  parameters: {
    nextjs: { navigation: { pathname: "/home-value", query: { address: VISITOR.address } } },
  },
};

/** Asked with nothing filled in: each required field says what it needs. */
export const ValidationErrors: Story = {
  play: async ({ canvasElement }) => {
    await fillAndSubmit(canvasElement, { submit: /Ask for my home value/ });
    await waitForText(canvasElement, "Add the address so I can pull the right sales.");
  },
};

/** Sent: "Got it. Check your inbox." with the address the seller gave. */
export const Submitted: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.selectOptions(
      within(canvasElement).getByLabelText("Thinking about selling"),
      "3-6mo",
    );
    await fillAndSubmit(canvasElement, {
      fields: {
        "Home address": VISITOR.address,
        Name: VISITOR.name,
        Email: VISITOR.email,
      },
      consent: /Terms of Service/,
      submit: /Ask for my home value/,
    });
    await waitForText(canvasElement, /Check your inbox\./);
  },
};
