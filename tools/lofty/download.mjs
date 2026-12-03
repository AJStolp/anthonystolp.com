#!/usr/bin/env node
/**
 * Saves a backup of AJ's Lofty leads, notes and call history. Only reads.
 *
 * 1. In one Terminal window, open the tunnel and leave it running:
 *      ssh -N -L 8443:api.lofty.com:443 <the n8n server>
 * 2. In another, run this and paste the n8n_leads key when asked:
 *      node tools/lofty/download.mjs
 *
 * Files go to ~/lofty-backup/<time>, or to the folder named after the command.
 * The key is typed into a hidden prompt, and is never printed or saved.
 */
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { backUp, repoAround } from "./backup.mjs";
import { loftyReader, sendThroughTunnel, tunnelIsOpen } from "./lofty-read.mjs";

const PORT = 8443;

function askForKey() {
  return new Promise((answer, fail) => {
    const input = process.stdin;
    process.stdout.write("Lofty n8n_leads key (hidden): ");
    input.setRawMode(true);
    input.setEncoding("utf8");
    input.resume();
    let typed = "";
    const finish = (done) => {
      input.setRawMode(false);
      input.pause();
      input.removeListener("data", onData);
      process.stdout.write("\n");
      done();
    };
    const onData = (text) => {
      for (const ch of text) {
        if (ch === "\r" || ch === "\n") return finish(() => answer(typed.trim()));
        if (ch === "\u0003") return finish(() => fail(new Error("Stopped. Nothing was saved.")));
        typed = ch === "\u007f" ? typed.slice(0, -1) : typed + ch;
      }
    };
    input.on("data", onData);
  });
}

async function main() {
  const started = new Date().toISOString().replace(/[:.]/g, "-");
  const folder = resolve(process.argv[2] ?? join(homedir(), "lofty-backup", started));
  const repo = repoAround(folder);
  if (repo) throw new Error(`${folder} is inside the git repo ${repo}. Choose a folder outside it.`);

  if (!(await tunnelIsOpen(PORT))) {
    throw new Error(
      `No tunnel on port ${PORT}. Open one first and leave it running:\n` +
        `  ssh -N -L ${PORT}:api.lofty.com:443 <the n8n server>`,
    );
  }
  if (!process.stdin.isTTY) throw new Error("Run this in a Terminal window, so the key can be typed in hidden.");

  const key = await askForKey();
  if (!/^[\x21-\x7e]+$/.test(key)) throw new Error("That key is empty or has a character a key cannot have.");

  const get = loftyReader({ send: sendThroughTunnel({ port: PORT, key }) });
  const summary = await backUp({ get, folder, say: console.log });

  console.log(`\nSaved in ${folder}`);
  console.log(`Leads saved: ${summary.leadsSaved} (Lofty's own total: ${summary.loftyTotal ?? "not given"})`);
  console.table(summary.counts);
  if (summary.leadsOfOthersLeftOut) console.log(`Left out, assigned to someone else: ${summary.leadsOfOthersLeftOut}`);
  if (summary.complete) {
    console.log("Complete: every read worked.");
  } else {
    console.log(`NOT complete: ${summary.failures.length} problems, listed in summary.json.`);
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
