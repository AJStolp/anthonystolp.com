// Test only: replaces fetch so the real createLoftyLead runs and every lead it
// would send to the n8n relay lands in `posts` instead (T-137, T-139). Bun
// loads .env.local, which can hold a live LOFTY_RELAY_URL and
// LOFTY_RELAY_SECRET, so any test that can reach a Lofty push installs this
// first and restores fetch and both variables afterwards. Other URLs get a 404.

export const FAKE_RELAY_URL = "https://n8n.test/webhook/lofty-site-lead";
export const FAKE_RELAY_SECRET = "relay_test";

export type FakeLofty = {
  // The JSON body of each relay request, in order.
  posts: Record<string, unknown>[];
  // The headers of each relay request, in the same order as posts.
  headers: Headers[];
  // "ok" answers 200 with an id, as the relay does when Lofty creates the
  // lead; "error" answers 500; "reject" makes fetch throw, as a network
  // failure does.
  mode: "ok" | "error" | "reject";
  restore: () => void;
};

export function fakeLofty(): FakeLofty {
  const realFetch = globalThis.fetch;
  const realUrl = process.env.LOFTY_RELAY_URL;
  const realSecret = process.env.LOFTY_RELAY_SECRET;
  process.env.LOFTY_RELAY_URL = FAKE_RELAY_URL;
  process.env.LOFTY_RELAY_SECRET = FAKE_RELAY_SECRET;

  const put = (name: string, value: string | undefined) => {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  };
  const fake: FakeLofty = {
    posts: [],
    headers: [],
    mode: "ok",
    restore: () => {
      globalThis.fetch = realFetch;
      put("LOFTY_RELAY_URL", realUrl);
      put("LOFTY_RELAY_SECRET", realSecret);
    },
  };

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url !== FAKE_RELAY_URL || init?.method !== "POST") {
      return new Response("not found", { status: 404 });
    }
    fake.posts.push(JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
    fake.headers.push(new Headers(init?.headers));
    if (fake.mode === "reject") throw new TypeError("fetch failed");
    if (fake.mode === "error") {
      return Response.json({ status: 500, id: null }, { status: 500 });
    }
    return Response.json({ status: 200, id: `L${fake.posts.length}` });
  }) as typeof fetch;

  return fake;
}
