/** Saves every lead assigned to one person, exactly as Lofty sends it. */
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { LoftyRefused, readList, readPages } from "./lofty-read.mjs";

/** What is read for each lead. `limit` means the list comes in pages. */
export const KINDS = [
  { kind: "lead", path: (id) => `/v1.0/leads/${id}`, single: true },
  { kind: "notes", path: (id) => `/v1.0/notes?leadId=${id}&includeSystemNote=true`, name: "notes" },
  { kind: "calls", path: (id) => `/v1.0/calls?leadId=${id}`, name: "calls", limit: 100 },
  { kind: "emails", path: (id) => `/v1.0/communication/email?leadId=${id}`, name: "emails", limit: 1000 },
  { kind: "texts", path: (id) => `/v1.0/communication/text?leadId=${id}`, name: "texts", limit: 1000 },
  { kind: "timeline", path: (id) => `/v2.0/leads/${id}/activities`, name: "activities", limit: 1000 },
  { kind: "loggedCalls", path: (id) => `/v1.0/logType?leadId=${id}&logType=logCall`, name: "logType", limit: 1000 },
  { kind: "loggedEmails", path: (id) => `/v1.0/logType?leadId=${id}&logType=logEmail`, name: "logType", limit: 1000 },
  { kind: "loggedTexts", path: (id) => `/v1.0/logType?leadId=${id}&logType=logText`, name: "logType", limit: 1000 },
  { kind: "tasks", path: (id) => `/v1.0/tasks?leadId=${id}`, name: "taskList" },
  { kind: "appointments", path: (id) => `/v1.0/appts?leadId=${id}` },
];

/** The git repo a folder is in, or null. Lead records must never be in one. */
export function repoAround(folder) {
  for (let at = resolve(folder); ; at = dirname(at)) {
    if (existsSync(join(at, ".git"))) return at;
    if (dirname(at) === at) return null;
  }
}

function saveJson(file, value) {
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600, flag: "wx" });
}

async function readKind(get, spec, id) {
  const path = spec.path(id);
  if (spec.single) {
    const { raw } = await get(path);
    return { pages: [{ path, raw }], rows: [null], total: null };
  }
  return spec.limit
    ? readPages(get, path, spec.name, spec.limit)
    : readList(get, path, spec.name);
}

/**
 * Fills `folder` with leads/<id>.json, lead-list.json and summary.json, and
 * returns the summary. `complete` is true only when nothing failed.
 */
export async function backUp({ get, folder, say = () => {} }) {
  const repo = repoAround(folder);
  if (repo) throw new Error(`${folder} is inside the git repo ${repo}. Choose a folder outside it.`);

  const me = await get("/v1.0/me");
  const myId = me.data.memberUserId ?? me.data.id;
  if (!Number.isSafeInteger(myId)) throw new Error("Lofty did not say which user this key belongs to.");

  const list = await readPages(get, `/v1.0/leads?assignedUserId=${myId}&sort=CreateTime&desc=false`, "leads", 100);
  if (!list.rows.length) throw new Error("Lofty returned no leads for this key. Nothing was saved.");

  const mine = list.rows.filter((lead) => String(lead.assignedUserId) === String(myId));
  const listed = new Map(mine.map((lead) => [lead.leadId, lead]));
  const ids = [...listed.keys()];
  const odd = ids.find((id) => !Number.isSafeInteger(id) || id <= 0);
  if (odd !== undefined) throw new Error(`A lead id is missing or too big to read exactly: ${odd}. Nothing was saved.`);
  if (!ids.length) throw new Error("None of the leads Lofty returned are assigned to this key's user. Nothing was saved.");

  mkdirSync(join(folder, "leads"), { recursive: true, mode: 0o700 });
  // The list can hold other agents' leads, so only AJ's own are kept from it.
  saveJson(join(folder, "lead-list.json"), { myId, ids });

  const counts = Object.fromEntries(KINDS.map(({ kind }) => [kind, 0]));
  const failures = [];
  for (const [index, id] of ids.entries()) {
    const saved = {};
    for (const spec of KINDS) {
      try {
        const { pages, rows, total } = await readKind(get, spec, id);
        saved[spec.kind] = { pages, count: rows.length, loftyTotal: total };
        counts[spec.kind] += rows.length;
        if (typeof total === "number" && total !== rows.length) {
          failures.push({ leadId: id, kind: spec.kind, why: `Lofty says ${total}, but ${rows.length} were read` });
        }
      } catch (err) {
        if (err instanceof LoftyRefused) throw err;
        // An answer we could not count is still worth keeping.
        if (err.pages) saved[spec.kind] = { pages: err.pages, count: null, loftyTotal: null };
        failures.push({ leadId: id, kind: spec.kind, why: err instanceof Error ? err.message : String(err) });
      }
    }
    saveJson(join(folder, "leads", `${id}.json`), { leadId: id, listed: listed.get(id), reads: saved });
    say(`Saved lead ${index + 1} of ${ids.length}`);
  }

  const summary = {
    complete: failures.length === 0,
    leadsSaved: ids.length,
    leadsLoftyListed: list.rows.length,
    loftyTotal: list.total,
    leadsOfOthersLeftOut: list.rows.length - mine.length,
    counts,
    failures,
  };
  saveJson(join(folder, "summary.json"), summary);
  return summary;
}
