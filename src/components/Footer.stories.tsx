import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Footer } from "./Footer";

/**
 * The site footer: Anthony's office, cell and email, the site, town and
 * guide links, the compact River Report row, and the wordmark. Contact
 * details come from the agent profile. The Northwoods page passes its own
 * wordmark and team contacts; every other page passes nothing.
 */
const meta = {
  title: "Public/Footer",
  component: Footer,
} satisfies Meta<typeof Footer>;

export default meta;
type Story = StoryObj<typeof meta>;

/** As on every page but Northwoods. */
export const Default: Story = {};
