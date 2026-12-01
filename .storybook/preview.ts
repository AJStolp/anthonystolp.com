import type { Preview } from "@storybook/nextjs-vite";
import { stubSiteApi, type LeadReply } from "../src/storybook/site-api";
// The Tailwind v4 entry, with the @theme tokens (ink, cream-deep, accent, ...).
// Without it every story renders unstyled.
import "../src/app/globals.css";

const preview: Preview = {
  // A docs page for every component, built from its stories' descriptions.
  tags: ["autodocs"],
  parameters: {
    layout: "fullscreen",
    // Every component here is App Router, so next/navigation gets the app
    // router mock rather than the pages one.
    nextjs: { appDirectory: true },
    // Violations show in the Accessibility panel and do not fail a story.
    a11y: { test: "todo" },
    controls: { expanded: true },
  },
  // No story reaches a real endpoint. A story picks what /api/lead answers
  // with `parameters.leadApi`; the default is a successful signup.
  beforeEach: ({ parameters }) =>
    stubSiteApi((parameters.leadApi as LeadReply | undefined) ?? "accepted"),
};

export default preview;
