import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { userEvent, within } from "storybook/test";
import { SOLD_LISTING, VISITOR, fillAndSubmit, waitForText } from "@/storybook/fixtures";
import { SaveHomeForm } from "./SaveHomeForm";
import raw from "@content/templates/property";
import { load } from "@/content/load";
import { schema } from "@/content/schema/template-property";

// The form's words, from content/templates/property.ts (T-220).
const copy = load(schema, raw, "templates/property.ts").saveHome;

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
    await userEvent.click(within(canvasElement).getByRole("button", { name: copy.save.button }));
  },
};

/** Saved: the button and form give way to the confirmation line. */
export const Saved: Story = {
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole("button", { name: copy.save.button }));
    await fillAndSubmit(canvasElement, {
      fields: {
        [copy.firstName]: VISITOR.firstName,
        [copy.lastName]: VISITOR.lastName,
        [copy.email]: VISITOR.email,
      },
      consent: /Terms/,
      submit: copy.save.submit,
    });
    await waitForText(canvasElement, copy.save.done);
  },
};
