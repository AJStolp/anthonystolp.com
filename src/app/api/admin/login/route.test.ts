import { afterAll, beforeEach, describe, expect, mock, test } from "bun:test";

// T-196: the admin login takes an email with the password.
let limited = false;
const real = await import("@/lib/bot-defense");
mock.module("@/lib/bot-defense", () => ({
  ...real,
  checkRateLimit: async () => (limited ? { status: 429, body: { error: "Too many requests" } } : null),
}));

const before = { password: process.env.ADMIN_PASSWORD, secret: process.env.ADMIN_COOKIE_SECRET };
afterAll(() => {
  for (const [name, value] of [["ADMIN_PASSWORD", before.password], ["ADMIN_COOKIE_SECRET", before.secret]] as const) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  mock.module("@/lib/bot-defense", () => real);
});

const { POST } = await import("./route");
const { ADMIN_COOKIE, verifySessionCookie } = await import("@/lib/admin-auth");

const EMAIL = "lead@anthonystolp.com";
beforeEach(() => {
  limited = false;
  process.env.ADMIN_PASSWORD = "made-up-password";
  process.env.ADMIN_COOKIE_SECRET = "made-up-secret";
});

const login = (body: unknown) =>
  POST(
    new Request("http://localhost/api/admin/login", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
const cookieOf = (res: Response) =>
  new RegExp(`${ADMIN_COOKIE}=([^;]+)`).exec(res.headers.get("set-cookie") ?? "")?.[1];

describe("POST /api/admin/login", () => {
  test.each([EMAIL, "Lead@AnthonyStolp.com", `  ${EMAIL} `])("%p and the password sign in", async (email) => {
    const res = await login({ email, password: "made-up-password" });
    expect(res.status).toBe(200);
    expect(await verifySessionCookie(decodeURIComponent(cookieOf(res) ?? ""))).toBe(true);
  });

  test("a wrong email and a wrong password get the same answer and no session", async () => {
    const answers: string[] = [];
    for (const body of [
      { email: "someone@anthonystolp.com", password: "made-up-password" },
      { email: EMAIL, password: "wrong" },
      { email: "x", password: "wrong" },
    ]) {
      const res = await login(body);
      expect(res.status).toBe(401);
      expect(cookieOf(res)).toBeUndefined();
      answers.push(await res.text());
    }
    expect(new Set(answers).size).toBe(1);
  });

  test("the password alone no longer signs in", async () => {
    for (const body of [{ password: "made-up-password" }, { email: "", password: "made-up-password" }, "{"]) {
      const res = await login(body);
      expect(res.status).toBe(400);
      expect(cookieOf(res)).toBeUndefined();
    }
  });

  test("nobody signs in when no password is set", async () => {
    for (const unset of ["", undefined]) {
      if (unset === undefined) delete process.env.ADMIN_PASSWORD;
      else process.env.ADMIN_PASSWORD = unset;
      expect((await login({ email: EMAIL, password: "undefined" })).status).toBe(401);
    }
  });

  test("the limit on tries comes before the check, even with the right login", async () => {
    limited = true;
    const res = await login({ email: EMAIL, password: "made-up-password" });
    expect(res.status).toBe(429);
    expect(cookieOf(res)).toBeUndefined();
  });
});

// T-241: a device Anthony signs in on is his, and its visits leave the reports.
describe("the internal mark at sign in", () => {
  const setCookies = (res: Response) => res.headers.getSetCookie();
  const markOf = (res: Response) => setCookies(res).find((c) => c.startsWith("as_internal="));

  test("a successful sign in marks the device for 400 days, readable by the page", async () => {
    const res = await login({ email: EMAIL, password: "made-up-password" });
    expect(res.status).toBe(200);
    const mark = markOf(res);
    expect(mark).toBeDefined();
    expect(mark).toStartWith("as_internal=1;");
    expect(mark).toContain(`Max-Age=${400 * 24 * 60 * 60}`);
    expect(mark).toContain("Path=/");
    expect(mark!.toLowerCase()).not.toContain("httponly");
  });

  test("the admin session cookie is unchanged: HttpOnly, 7 days, and still valid", async () => {
    const res = await login({ email: EMAIL, password: "made-up-password" });
    const session = setCookies(res).find((c) => c.startsWith(`${ADMIN_COOKIE}=`));
    expect(session).toBeDefined();
    expect(session!.toLowerCase()).toContain("httponly");
    expect(session).toContain(`Max-Age=${7 * 24 * 60 * 60}`);
    expect(await verifySessionCookie(decodeURIComponent(cookieOf(res) ?? ""))).toBe(true);
  });

  test("a failed or limited sign in marks nothing", async () => {
    expect(markOf(await login({ email: EMAIL, password: "wrong" }))).toBeUndefined();
    limited = true;
    expect(markOf(await login({ email: EMAIL, password: "made-up-password" }))).toBeUndefined();
  });
});
