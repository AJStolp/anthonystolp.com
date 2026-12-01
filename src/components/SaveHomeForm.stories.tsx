import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { userEvent, within } from "storybook/test";
import { SOLD_LISTING, VISITOR, fillAndSubmit, waitForText } from "@/storybook/fixtures";
import { SaveHomeForm } from "./SaveHomeForm";

/**
 * A button on every property page that opens a small inline email form,
 * never a modal. A home still on the market is saved (`save`); a pending or
 * sold one can only point to others like it (`similar`).
 */
const meta = {
  title: "Public/SaveHomeForm",
  component: SaveHomeForm,
  args: {
    slug: SOLD_LISTING.slug,
    address: SOLD_LISTING.address,
    status: "active",
    variant: "save",
  },
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-md px-6 pb-6">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SaveHomeForm>;

export default meta;
type Story = StoryObj<typeof meta>;

/** An active listing, closed: one "Save this home" button. */
export const Default: Story = {};

/** A sold listing, closed: "Get homes like this one". */
export const Similar: Story = {
  args: { status: "sold", variant: "similar" },
};

/** The button pressed: the form opens below it with focus in First name. */
export const Open: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Save this home" }));
  },
};

/** Saved: the button and form give way to the confirmation line. */
export const Saved: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: "Save this home" }));
    await fillAndSubmit(canvasElement, {
      fields: {
        "First name": VISITOR.firstName,
        "Last name": VISITOR.lastName,
        Email: VISITOR.email,
      },
      consent: /Terms/,
      submit: "Save",
    });
    await waitForText(canvasElement, /^Saved\. I'll email you this home's details/);
  },
};
