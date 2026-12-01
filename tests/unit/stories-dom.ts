// A browser DOM for tests/unit/stories.test.tsx (T-154), registered before
// React or any story loads, so react-dom sees a document when it starts.
// The test unregisters it when it finishes, so the files after it in the same
// `bun test` process run without one, as they always have.
import { GlobalRegistrator } from "@happy-dom/global-registrator";

/** Bun's own fetch, put back once the DOM is gone. */
export const bunFetch = globalThis.fetch;

// The URL Storybook's preview frame has, so a story that adds query
// parameters keeps Storybook's own.
GlobalRegistrator.register({
  url: "http://localhost:6006/iframe.html?id=storybook&viewMode=story",
});
