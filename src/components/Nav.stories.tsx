import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { Nav } from "./Nav";
import raw from "@content/site/chrome";
import { load } from "@/content/load";
import { schema } from "@/content/schema/site-chrome";

// The header's words, from content/site/chrome.ts (T-212), as PublicShell passes them.
const copy = load(schema, raw, "site/chrome.ts").nav;

/**
 * The fixed site header. From `lg` up the links sit in the bar and the bar
 * hides while the visitor scrolls down; below `lg` there is a menu button and
 * the bar always stays. The open menu behaves like a dialog: focus moves to
 * its first link, Escape closes it, and the page behind goes inert.
 */
const meta = {
  title: "Public/Nav",
  component: Nav,
  args: { copy },
  decorators: [
    (Story) => (
      <>
        <Story />
        {/* Room to scroll, so the scroll states can be reached. */}
        <div aria-hidden style={{ height: "300vh" }} className="bg-cream-deep" />
      </>
    ),
  ],
} satisfies Meta<typeof Nav>;

export default meta;
type Story = StoryObj<typeof meta>;

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

async function scrollTo(y: number) {
  window.scrollTo(0, y);
  window.dispatchEvent(new Event("scroll"));
  await nextFrame();
  await nextFrame();
}

/** At the top of the page: white bar, no blur, links visible from `lg` up. */
export const Default: Story = {
  play: async () => {
    await scrollTo(0);
  },
};

/**
 * Scrolled past 80px and then back up a little. The bar comes back with the
 * translucent blurred background (`withBg`). Scrolling down instead hides it
 * from `lg` up, unless it holds focus or the visitor asked for less motion.
 */
export const Scrolled: Story = {
  play: async ({ canvasElement }) => {
    await scrollTo(600);
    await scrollTo(500);
    const header = canvasElement.ownerDocument.querySelector("header");
    await waitFor(() => expect(header?.className).toContain("backdrop-blur-md"));
  },
};

/** Phone width, menu closed. The button says what it does and names the panel it controls. */
export const MobileClosed: Story = {
  globals: { viewport: { value: "mobile1", isRotated: false } },
  play: async ({ canvasElement }) => {
    const button = within(canvasElement).getByRole("button", { name: copy.openMenu });
    await expect(button).toHaveAttribute("aria-expanded", "false");
  },
};

/** Phone width, menu opened with the button. Focus lands on the first link. */
export const MobileOpen: Story = {
  globals: { viewport: { value: "mobile1", isRotated: false } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: copy.openMenu }));
    const button = canvas.getByRole("button", { name: copy.closeMenu });
    await expect(button).toHaveAttribute("aria-expanded", "true");
    const panel = canvasElement.ownerDocument.getElementById("mobile-nav");
    await expect(panel).not.toHaveAttribute("hidden");
    await waitFor(() =>
      expect(canvasElement.ownerDocument.activeElement?.textContent).toBe(copy.links[0].text),
    );
  },
};
