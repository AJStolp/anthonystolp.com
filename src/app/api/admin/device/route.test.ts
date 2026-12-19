import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { NextRequest } from "next/server";

// T-241: /admin/device marks or clears this device, and only for the admin.
const before = process.env.ADMIN_COOKIE_SECRET;
afterAll(() => {
  if (before === undefined) delete process.env.ADMIN_COOKIE_SECRET;
  else process.env.ADMIN_COOKIE_SECRET = before;
});
beforeEach(() => {
  process.env.ADMIN_COOKIE_SECRET = "made-up-secret";
});

const { POST } = await import("./route");
const { ADMIN_COOKIE, createSessionCookie } = await import("@/lib/admin-auth");

async function send(mark: string | null, { signedIn = true }: { signedIn?: boolean } = {}) {
  const body = new FormData();
  if (mark !== null) body.set("mark", mark);
  const headers = new Headers();
  if (signedIn) headers.set("cookie", `${ADMIN_COOKIE}=${await createSessionCookie()}`);
  return POST(new NextRequest("http://localhost/api/admin/device", { method: "POST", body, headers }));
}

const markOf = (res: Response) => res.headers.getSetCookie().find((c) => c.startsWith("as_internal="));

describe("POST /api/admin/device", () => {
  test("mark=on marks the device for 400 days and goes back to the page", async () => {
    const res = await send("on");
    expect(res.status).toBe(303);
    expect(new URL(res.headers.get("location")!).pathname).toBe("/admin/device");
    expect(markOf(res)).toStartWith("as_internal=1;");
    expect(markOf(res)).toContain(`Max-Age=${400 * 24 * 60 * 60}`);
  });

  test("mark=off clears it", async () => {
    const res = await send("off");
    expect(res.status).toBe(303);
    expect(markOf(res)).toStartWith("as_internal=;");
    expect(markOf(res)).toContain("Max-Age=0");
  });

  test("neither touches the admin session", async () => {
    for (const mark of ["on", "off"]) {
      const res = await send(mark);
      expect(res.headers.getSetCookie().some((c) => c.startsWith(`${ADMIN_COOKIE}=`))).toBe(false);
    }
  });

  test("anything else is refused and changes nothing", async () => {
    for (const mark of ["yes", "", null]) {
      const res = await send(mark);
      expect(res.status).toBe(400);
      expect(markOf(res)).toBeUndefined();
    }
  });

  test("without a session it answers 401 and changes nothing", async () => {
    const res = await send("on", { signedIn: false });
    expect(res.status).toBe(401);
    expect(markOf(res)).toBeUndefined();
  });
});
