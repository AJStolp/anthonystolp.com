import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import net from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { backUp, KINDS } from "../../tools/lofty/backup.mjs";
import { loftyReader, LoftyRefused, ReadFailed, tunnelIsOpen } from "../../tools/lofty/lofty-read.mjs";

// Nothing here can reach Lofty: every read goes to the fake `send` below.

type Reply = { status: number; headers: Record<string, string>; body: string };
type Lead = { leadId: number; assignedUserId: number };

const ME = 844;
const reply = (body: unknown, status = 200, headers: Record<string, string> = {}): Reply => ({
  status,
  headers,
  body: typeof body === "string" ? body : JSON.stringify(body),
});

// A small Lofty. `rows` holds the records of each list, and the pages it sends
// are smaller than asked for, as the real one's may be.
function fakeLofty(leads: Lead[], rows: Record<string, unknown[]> = {}, pageSize = 2) {
  const paths: string[] = [];
  const override = new Map<string, (path: string) => Reply>();
  const send = async (path: string): Promise<Reply> => {
    paths.push(path);
    for (const [part, answer] of override) if (path.includes(part)) return answer(path);
    const url = new URL(path, "https://lofty.test");
    const offset = Number(url.searchParams.get("offset") ?? 0);
    const page = (all: unknown[]) => all.slice(offset, offset + pageSize);
    if (url.pathname === "/v1.0/me") return reply({ id: 1, memberUserId: ME });
    if (url.pathname === "/v1.0/leads") {
      return reply({ _metadata: { total: leads.length }, leads: page(leads) });
    }
    if (url.pathname.endsWith("/activities")) return reply({ activities: page(rows.timeline ?? []) });
    if (url.pathname.startsWith("/v1.0/leads/")) return reply(`{"lead":{"raw":  true}}`);
    if (url.pathname === "/v1.0/notes") return reply({ notes: rows.notes ?? null });
    if (url.pathname === "/v1.0/calls") {
      const calls = rows.calls ?? [];
      return reply({ calls: page(calls), get_metadata: { total: calls.length } });
    }
    if (url.pathname === "/v1.0/communication/email") return reply({ emails: page(rows.emails ?? []) });
    if (url.pathname === "/v1.0/communication/text") return reply({ texts: page(rows.texts ?? []) });
    if (url.pathname === "/v1.0/logType") return reply({ logType: page(rows[url.searchParams.get("logType")!] ?? []) });
    if (url.pathname === "/v1.0/tasks") return reply({ taskList: rows.tasks ?? [] });
    if (url.pathname === "/v1.0/appts") return reply(rows.appointments ?? []);
    return reply({ code: 404 }, 404);
  };
  return { paths, override, send };
}

const waits: number[] = [];
const sleep = async (ms: number) => void waits.push(ms);
const reader = (send: (path: string) => Promise<Reply>) => loftyReader({ send, sleep, paceMs: 0 });

let root: string;
let folder: string;
beforeEach(() => {
  waits.length = 0;
  root = mkdtempSync(join(tmpdir(), "lofty-backup-"));
  folder = join(root, "out");
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const mine = (leadId: number): Lead => ({ leadId, assignedUserId: ME });
const savedLead = (id: number) => JSON.parse(readFileSync(join(folder, "leads", `${id}.json`), "utf8"));

describe("the backup", () => {
  test("saves every lead and counts every kind of record across pages", async () => {
    const lofty = fakeLofty([mine(1), mine(2), mine(3)], {
      notes: [{ noteId: 1 }],
      calls: [{ id: 1 }, { id: 2 }, { id: 3 }],
      logCall: [{ id: 9 }],
      tasks: [{ id: 5 }],
      appointments: [{ id: 6 }],
    });
    const summary = await backUp({ get: reader(lofty.send), folder });

    expect(summary.complete).toBe(true);
    expect(summary.failures).toEqual([]);
    expect(summary.leadsSaved).toBe(3);
    expect(summary.counts).toMatchObject({
      lead: 3, notes: 3, calls: 9, loggedCalls: 3, loggedTexts: 0, tasks: 3, appointments: 3,
    });
    expect(readdirSync(join(folder, "leads")).sort()).toEqual(["1.json", "2.json", "3.json"]);
    expect(Object.keys(savedLead(1).reads)).toEqual(KINDS.map((k) => k.kind));
  });

  test("keeps Lofty's exact text", async () => {
    await backUp({ get: reader(fakeLofty([mine(1)]).send), folder });
    expect(savedLead(1).reads.lead.pages[0].raw).toBe(`{"lead":{"raw":  true}}`);
    expect(savedLead(1).listed).toEqual(mine(1));
  });

  test("leaves out a lead assigned to someone else", async () => {
    const lofty = fakeLofty([mine(1), { leadId: 2, assignedUserId: -1 }]);
    const summary = await backUp({ get: reader(lofty.send), folder });
    expect(summary.leadsSaved).toBe(1);
    expect(summary.leadsOfOthersLeftOut).toBe(1);
    expect(existsSync(join(folder, "leads", "2.json"))).toBe(false);
    expect(lofty.paths.some((p) => p.includes("leadId=2"))).toBe(false);
  });

  test("only this Mac account can read the files", async () => {
    await backUp({ get: reader(fakeLofty([mine(1)]).send), folder });
    expect(statSync(folder).mode & 0o777).toBe(0o700);
    expect(statSync(join(folder, "leads", "1.json")).mode & 0o777).toBe(0o600);
    expect(statSync(join(folder, "summary.json")).mode & 0o777).toBe(0o600);
  });

  test("refuses a folder inside a git repo before reading anything", async () => {
    mkdirSync(join(root, ".git"));
    const lofty = fakeLofty([mine(1)]);
    await expect(backUp({ get: reader(lofty.send), folder })).rejects.toThrow("inside the git repo");
    expect(lofty.paths).toEqual([]);
  });

  test("says not complete when one read fails, and still saves the rest", async () => {
    const lofty = fakeLofty([mine(1), mine(2)]);
    lofty.override.set("/v1.0/notes?leadId=1&", () => reply({ code: 200127 }, 403));
    const summary = await backUp({ get: reader(lofty.send), folder });
    expect(summary.complete).toBe(false);
    expect(summary.failures).toEqual([{ leadId: 1, kind: "notes", why: "status 403, code 200127" }]);
    expect(readdirSync(join(folder, "leads"))).toHaveLength(2);
  });

  test("says not complete when an answer has no list, rather than counting none", async () => {
    const lofty = fakeLofty([mine(1)]);
    lofty.override.set("/v1.0/communication/text", () => reply({ somethingElse: [] }));
    const summary = await backUp({ get: reader(lofty.send), folder });
    expect(summary.complete).toBe(false);
    expect(summary.failures[0].kind).toBe("texts");
  });

  test("keeps an answer it could not count, and names what is in it but no values", async () => {
    const lofty = fakeLofty([mine(1)]);
    const odd = `{"first":["Pat"],"second":[],"who":"Sam"}`;
    lofty.override.set("/v1.0/appts", () => reply(odd));
    const summary = await backUp({ get: reader(lofty.send), folder });
    expect(summary.complete).toBe(false);
    expect(summary.failures[0].why).toContain("{ first: list, second: list, who: string }");
    expect(JSON.stringify(summary)).not.toContain("Pat");
    expect(savedLead(1).reads.appointments.pages[0].raw).toBe(odd);
  });

  test("reads appointments from a list under any name", async () => {
    const lofty = fakeLofty([mine(1)]);
    lofty.override.set("/v1.0/appts", () => reply({ someName: [{ id: 6 }] }));
    const summary = await backUp({ get: reader(lofty.send), folder });
    expect(summary.complete).toBe(true);
    expect(summary.counts.appointments).toBe(1);
  });

  test("says not complete when Lofty's call total is not what was read", async () => {
    const lofty = fakeLofty([mine(1)]);
    lofty.override.set("/v1.0/calls", () => reply({ calls: [], get_metadata: { total: 4 } }));
    const summary = await backUp({ get: reader(lofty.send), folder });
    expect(summary.failures[0].why).toBe("Lofty says 4, but 0 were read");
  });

  test("stops when Lofty repeats a page instead of reading forever", async () => {
    const lofty = fakeLofty([mine(1)]);
    lofty.override.set("/v1.0/leads?", () => reply({ leads: [mine(1)] }));
    await expect(backUp({ get: reader(lofty.send), folder })).rejects.toThrow("same page twice");
    expect(existsSync(folder)).toBe(false);
  });

  test("saves nothing when Lofty returns no leads, or an id it cannot read exactly", async () => {
    await expect(backUp({ get: reader(fakeLofty([]).send), folder })).rejects.toThrow("no leads");
    const huge = fakeLofty([mine(2 ** 60)]);
    await expect(backUp({ get: reader(huge.send), folder })).rejects.toThrow("too big");
    expect(existsSync(folder)).toBe(false);
  });

  test("stops at once when Lofty refuses the key partway", async () => {
    const lofty = fakeLofty([mine(1), mine(2)]);
    lofty.override.set("/v1.0/tasks?leadId=1", () => reply({ code: 200136 }, 401));
    await expect(backUp({ get: reader(lofty.send), folder })).rejects.toBeInstanceOf(LoftyRefused);
    expect(lofty.paths.some((p) => p.includes("leadId=2"))).toBe(false);
    expect(existsSync(join(folder, "summary.json"))).toBe(false);
  });
});

describe("one read", () => {
  const replies = (...list: Array<Reply | Error>) => {
    let sent = 0;
    const send = async () => {
      const next = list[Math.min(sent++, list.length - 1)]!;
      if (next instanceof Error) throw next;
      return next;
    };
    return { get: reader(send), sent: () => sent };
  };

  test("waits as long as Lofty asks, then tries again", async () => {
    const r = replies(reply({ code: 20003 }, 429, { "x-ratelimit-reset": "4200" }), reply({ ok: 1 }));
    expect((await r.get("/x")).data).toEqual({ ok: 1 });
    expect(waits).toContain(4200);
  });

  test("tries again after a server error or a dropped connection", async () => {
    const r = replies(reply("oops", 502), new Error("socket hang up"), reply({ ok: 1 }));
    expect((await r.get("/x")).data).toEqual({ ok: 1 });
  });

  test("gives up after five tries", async () => {
    const r = replies(reply("oops", 500));
    await expect(r.get("/x")).rejects.toBeInstanceOf(ReadFailed);
    expect(r.sent()).toBe(5);
  });

  test("an error code inside a 200 is a failure", async () => {
    await expect(replies(reply({ code: 20017 })).get("/x")).rejects.toThrow("code 20017");
  });

  test("a blocked address is never retried", async () => {
    const r = replies(reply({ code: 200077 }, 429));
    await expect(r.get("/x")).rejects.toBeInstanceOf(LoftyRefused);
    expect(r.sent()).toBe(1);
  });
});

describe("the command", () => {
  const run = async (...args: string[]) => {
    const child = Bun.spawn(["node", resolve("tools/lofty/download.mjs"), ...args], {
      stdin: "ignore", stdout: "pipe", stderr: "pipe",
    });
    return { code: await child.exited, err: await new Response(child.stderr).text() };
  };

  test("refuses a folder in this repo", async () => {
    const { code, err } = await run(resolve("lofty-out"));
    expect(code).toBe(1);
    expect(err).toContain("inside the git repo");
  });

  test("knows an open port from a closed one", async () => {
    const server = net.createServer().listen(0, "127.0.0.1");
    await new Promise((up) => server.once("listening", up));
    const { port } = server.address() as net.AddressInfo;
    expect(await tunnelIsOpen(port)).toBe(true);
    await new Promise((down) => server.close(down));
    expect(await tunnelIsOpen(port)).toBe(false);
  });
});
