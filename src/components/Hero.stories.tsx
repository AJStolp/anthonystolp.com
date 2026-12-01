import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { CELL, SOLD_LISTING } from "@/storybook/fixtures";
import { Hero } from "./Hero";

/**
 * The homepage hero. The right side shows the newest pending or sold listing
 * as a card linking to its page; with none, it shows the `hero-wisco` photo.
 * `featured` is also null at build time, when Supabase has no env vars, so
 * the fallback is what a fresh deploy renders until ISR fills it in.
 */
const meta = {
  title: "Public/Hero",
  component: Hero,
  args: { cell: CELL, seasonal: null, featured: null },
} satisfies Meta<typeof Hero>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A sold listing: the card reads "Recently sold in Cedarburg" over its photo. */
export const WithFeaturedListing: Story = {
  args: { featured: SOLD_LISTING },
};

/** No listing to feature: the `hero-wisco` frame. */
export const Fallback: Story = {
  args: { featured: null },
};
