#!/usr/bin/env bun
/**
 * Loads a complete Lofty backup into our tables.
 *
 *   bun --env-file=<.env.local> tools/lofty/load.mjs <backup folder>           practice, changes nothing
 *   bun --env-file=<.env.local> tools/lofty/load.mjs <backup folder> --apply   the real run
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { countCheck, importAll } from "./import.mjs";
import { statusesLineUp, toRows } from "./to-rows.mjs";

export function readBackup(folder) {
  const summary = JSON.parse(readFileSync(join(folder, "summary.json"), "utf8"));
  if (summary.complete !== true) throw new Error("This backup is not complete. Make one that is, then try again.");
  const files = readdirSync(join(folder, "leads")).sort();
  if (files.length !== summary.leadsSaved) {
    throw new Error(`The backup should hold ${summary.leadsSaved} leads, but has ${files.length} files.`);
  }
  return files.map((file) => JSON.parse(readFileSync(join(folder, "leads", file), "utf8")));
}

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const folder = args.find((arg) => !arg.startsWith("--"));
  if (!folder) throw new Error("Name the backup folder.");

  const saved = readBackup(folder);
  const check = statusesLineUp(saved);
  console.log(
    check.lineUp
      ? `Phone statuses line up (${check.agree} checked).`
      : `Phone statuses do NOT line up (${check.disagree} wrong). Phones import as unknown, and a DNC mark makes the lead do not contact.`,
  );
  const rows = saved.map((one) => toRows(one, check));

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are not set.");
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  if (apply) {
    const report = await importAll(db, rows, console.log);
    console.log(`Added ${report.added}. Merged ${report.merged.length}. Possible duplicates ${report.possibleDuplicates.length}.`);
    for (const { loftyId, leadId } of report.merged) console.log(`  Lofty lead ${loftyId} joined lead ${leadId}`);
    for (const loftyId of report.possibleDuplicates) console.log(`  Lofty lead ${loftyId} may be a duplicate`);
  } else {
    console.log("Practice run: nothing was changed.");
  }
  const counts = await countCheck(db, rows);
  console.table(counts);
  if (apply && counts.some((c) => !c.same)) {
    console.log("Some counts differ. See the table.");
    process.exitCode = 1;
  }
}

if (import.meta.main) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  });
}
