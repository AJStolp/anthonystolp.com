// The site's own endpoints, answered inside the story (T-154). Every form here
// posts to /api/lead, and track() sends events to /api/track by sendBeacon or
// fetch. Storybook serves neither, and a story must never reach the live ones,
// so both are replaced for the length of each story.

/** What /api/lead answers in a story. */
export type LeadReply =
  /** A real signup: 200 with `accepted: true`. */
  | "accepted"
  /** The server failed: 500 with an error message. */
  | "failed"
  /** The honeypot's silent 200: `{ ok: true }` with no `accepted`. Nothing was saved. */
  | "not-accepted"
  /** Never answers, so the form stays on its submitting state. */
  | "pending";

export type ApiCall = { path: string; body: unknown };

/** Every request a story sent to /api/*, in order. Cleared when a story starts. */
export const apiCalls: ApiCall[] = [];

export const FAILED_MESSAGE = "Storybook: /api/lead answered 500.";

function pathOf(url: string): string {
  return new URL(url, window.location.href).pathname;
}

function parse(body: unknown): unknown {
  if (typeof body !== "string") return body ?? null;
  try {
    return JSON.parse(body);
  } catch {
    return body;
  }
}

function leadResponse(reply: LeadReply): Promise<Response> {
  if (reply === "pending") return new Promise<Response>(() => {});
  if (reply === "failed") {
    return Promise.resolve(Response.json({ error: FAILED_MESSAGE }, { status: 500 }));
  }
  if (reply === "not-accepted") return Promise.resolve(Response.json({ ok: true }));
  return Promise.resolve(Response.json({ accepted: true }));
}

/**
 * Answer /api/* in place, and return the undo. Anything outside /api/ still
 * goes to the real fetch.
 */
export function stubSiteApi(reply: LeadReply): () => void {
  apiCalls.length = 0;
  const realFetch = globalThis.fetch;
  const hadOwnBeacon = Object.prototype.hasOwnProperty.call(navigator, "sendBeacon");
  const ownBeacon = navigator.sendBeacon;

  const stubbedFetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const path = pathOf(url);
    if (!path.startsWith("/api/")) return realFetch(input, init);
    apiCalls.push({ path, body: parse(init?.body) });
    if (path === "/api/lead") return leadResponse(reply);
    return Promise.resolve(new Response(null, { status: 204 }));
  };
  globalThis.fetch = stubbedFetch as typeof fetch;

  Object.defineProperty(navigator, "sendBeacon", {
    configurable: true,
    writable: true,
    value: (url: string | URL, data?: BodyInit | null) => {
      apiCalls.push({ path: pathOf(String(url)), body: data ?? null });
      return true;
    },
  });

  return () => {
    globalThis.fetch = realFetch;
    if (hadOwnBeacon) {
      Object.defineProperty(navigator, "sendBeacon", {
        configurable: true,
        writable: true,
        value: ownBeacon,
      });
    } else {
      delete (navigator as { sendBeacon?: unknown }).sendBeacon;
    }
  };
}

/** The bodies posted to /api/lead since the story started. */
export function leadPosts(): unknown[] {
  return apiCalls.filter((c) => c.path === "/api/lead").map((c) => c.body);
}

/**
 * Add query parameters to the page's URL before a component reads
 * `window.location.search`, and return the undo. Storybook's own `id` and
 * `viewMode` parameters are kept.
 */
export function setSearch(query: Record<string, string>): () => void {
  const before = window.location.href;
  const url = new URL(before);
  for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
  window.history.replaceState(window.history.state, "", url);
  return () => window.history.replaceState(window.history.state, "", before);
}
