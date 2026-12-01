import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { SOLD_LISTING, VISITOR, fillAndSubmit, waitForText } from "@/storybook/fixtures";
import { PropertySignInForm } from "./PropertySignInForm";

/**
 * The open house sign in on a property page, on a dark panel. Posts to
 * `/api/lead` as `open-house` with the property's slug. Phone and the text
 * consent are optional; name, email and Terms are not.
 */
const meta = {
  title: "Public/PropertySignInForm",
  component: PropertySignInForm,
  args: { propertySlug: SOLD_LISTING.slug },
  decorators: [
    (Story) => (
      <div className="bg-ink p-6 text-white md:p-12">
        <div className="mx-auto max-w-xl">
          <Story />
        </div>
      </div>
    ),
  ],
} satisfies Meta<typeof PropertySignInForm>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Empty, with "No, I am not" working with an agent. */
export const Default: Story = {};

/** Signed in: the form gives way to "Thanks for stopping by." */
export const Success: Story = {
  play: async ({ canvasElement }) => {
    await fillAndSubmit(canvasElement, {
      fields: { Name: VISITOR.name, Email: VISITOR.email },
      consent: /Terms of Service/,
      submit: "Sign in",
    });
    await waitForText(canvasElement, "Thanks for stopping by.");
  },
};
