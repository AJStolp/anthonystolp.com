import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { userEvent } from "storybook/test";
import { PublicShell } from "./PublicShell";

/**
 * The frame every public page renders in: a skip link, the header, the
 * page's content in `<main id="main">`, then the footer. The header and
 * footer sit outside `<main>`, so "Skip to content" skips the nav. Press Tab
 * once in the canvas to see the link.
 */
const meta = {
  title: "Public/PublicShell",
  component: PublicShell,
  args: {
    className: "bg-white",
    children: (
      <div className="mx-auto max-w-3xl px-6 pt-32 pb-24">
        <h1 className="font-display text-4xl font-semibold text-ink">Page content</h1>
        <p className="mt-4 text-ink-soft">Each page styles its own main.</p>
      </div>
    ),
  },
} satisfies Meta<typeof PublicShell>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Skip link, Nav, the page, Footer. */
export const Default: Story = {};

/** The first Tab lands on "Skip to content", which slides into view. */
export const SkipLinkFocused: Story = {
  play: async () => {
    await userEvent.tab();
  },
};

/** A page with no header, like a property page: the skip link still leads to main. */
export const NoHeader: Story = {
  args: { header: null },
};
