import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { VISITOR, fillAndSubmit, waitForText } from "@/storybook/fixtures";
import { ListingAlertCard } from "./ListingAlertCard";
import { fillSlots } from "@/content/slots";
import raw from "@content/site/forms";
import { load } from "@/content/load";
import { schema } from "@/content/schema/site-forms";

// The card's words, from content/site/forms.ts (T-212).
const copy = load(schema, raw, "site/forms.ts").listingAlert;

/**
 * "Get new [Town] listings first": an inline sign up, never a modal. On a
 * town page the town is fixed; on the homepage `towns` adds a required town
 * dropdown. Anthony sets each alert up by hand in the MLS, and the copy
 * promises only that.
 */
const meta = {
  title: "Public/ListingAlertCard",
  component: ListingAlertCard,
  args: { town: "Cedarburg" },
  decorators: [
    (Story) => (
      <div className="mx-auto max-w-3xl px-6 pb-6">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof ListingAlertCard>;

export default meta;
type Story = StoryObj<typeof meta>;

/** On a town page: the town is part of the heading and the lead. */
export const Default: Story = {};

/** On the homepage: the visitor picks the town, and must. */
export const WithTownPicker: Story = {
  args: { town: "Ozaukee County", towns: ["Cedarburg", "Grafton", "Mequon"] },
};

/** Submitted on a town page: the form gives way to "You're set". */
export const Success: Story = {
  play: async ({ canvasElement }) => {
    await fillAndSubmit(canvasElement, {
      fields: {
        [copy.firstName]: VISITOR.firstName,
        [copy.lastName]: VISITOR.lastName,
        [copy.email]: VISITOR.email,
      },
      consent: /Terms/,
      submit: fillSlots(copy.submit, { town: "Cedarburg" }),
    });
    await waitForText(canvasElement, fillSlots(copy.done, { town: "Cedarburg" }));
  },
};
