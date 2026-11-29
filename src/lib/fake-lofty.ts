// Test only: replaces fetch so the real createLoftyLead runs and every lead it
// would send lands in `posts` instead (T-137). Bun loads .env.local, which can
// hold a live LOFTY_API_KEY, so any test that can reach a Lofty push installs
// this first and restores fetch afterwards. Other URLs get a 404.

import { LOFTY_LEADS_URL } from "./lofty";

export type FakeLofty = {
  // The JSON body of each create-lead request, in order.
  posts: Record<string, unknown>[];
  // "ok" answers 200 with an id; "reject" makes fetch throw, as a network
  // failure does.
  mode: "ok" | "reject";
  restore: () => void;
};

export function fakeLofty(): FakeLofty {
  const realFetch = globalThis.fetch;
  const realKey = process.env.LOFTY_API_KEY;
  process.env.LOFTY_API_KEY = "lofty_test";

  const fake: FakeLofty = {
    posts: [],
    mode: "ok",
    restore: () => {
      globalThis.fetch = realFetch;
      if (realKey === undefined) delete process.env.LOFTY_API_KEY;
      else process.env.LOFTY_API_KEY = realKey;
    },
  };

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url !== LOFTY_LEADS_URL) return new Response("not found", { status: 404 });
    fake.posts.push(JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>);
    if (fake.mode === "reject") throw new TypeError("fetch failed");
    return Response.json({ id: `L${fake.posts.length}` });
  }) as typeof fetch;

  return fake;
}
