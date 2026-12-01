import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { CELL } from "@/storybook/fixtures";
import { MobileContactBar } from "./MobileContactBar";

/**
 * The call and text bar fixed to the bottom of every public page on phones,
 * hidden from `md` up. A spacer above it keeps the bar off the footer and
 * the consent boxes. Pages with their own call buttons, or no visitors to
 * convert (`/admin`, `/card`), render nothing.
 */
const meta = {
  title: "Public/MobileContactBar",
  component: MobileContactBar,
  args: { cell: CELL },
  globals: { viewport: { value: "mobile1", isRotated: false } },
} satisfies Meta<typeof MobileContactBar>;

export default meta;
type Story = StoryObj<typeof meta>;

/** On any public page: Call Anthony and Text Anthony, side by side. */
export const Default: Story = {
  parameters: { nextjs: { navigation: { pathname: "/buy" } } },
};

/** Under /admin the bar renders nothing. */
export const HiddenOnAdmin: Story = {
  parameters: { nextjs: { navigation: { pathname: "/admin/leads" } } },
};
