import type { StorybookConfig } from "@storybook/nextjs-vite";

// Storybook for the public components (T-154). `nextjs-vite` runs the stories
// through Next's own handling of next/image, next/link, next/font and
// next/navigation, on Vite rather than webpack. Tailwind v4 comes in through
// the same postcss.config.mjs the site builds with, so no second config.
const config: StorybookConfig = {
  framework: "@storybook/nextjs-vite",
  stories: ["../src/**/*.stories.@(ts|tsx)"],
  addons: ["@storybook/addon-docs", "@storybook/addon-a11y"],
  // The hero's fallback frame and the headshot are files in public/.
  staticDirs: ["../public"],
  // No usage reports to Storybook's servers from this repo.
  core: { disableTelemetry: true },
};

export default config;
