/**
 * Reads from Lofty, and nothing else: every request here is a GET.
 *
 * Lofty blocks a key used from changing addresses (code 200136, 2026-11-28), so
 * requests go through an SSH tunnel to the n8n server. The tunnel only carries
 * bytes. TLS is still checked against api.lofty.com.
 */
import https from "node:https";
import net from "node:net";

const LOFTY = "api.lofty.com";
const MAX_TRIES = 5;

/** Lofty refused the key or this address. Trying again could get it blocked. */
export class LoftyRefused extends Error {}

/** One read failed. The rest of the backup can carry on. */
export class ReadFailed extends Error {}

const sleepFor = (ms) => new Promise((done) => setTimeout(done, ms));

export function tunnelIsOpen(port) {
  return new Promise((answer) => {
    const socket = net.connect({ host: "127.0.0.1", port });
    const finish = (open) => {
      socket.destroy();
      answer(open);
    };
    socket.setTimeout(3000, () => finish(false));
    socket.once("connect", () => finish(true));
    socket.once("error", () => finish(false));
  });
}

export function sendThroughTunnel({ port, key }) {
  return (path) =>
    new Promise((answer, fail) => {
      const req = https.request(
        {
          host: "127.0.0.1",
          port,
          path,
          method: "GET",
          servername: LOFTY,
          headers: {
            Host: LOFTY,
            Authorization: `token ${key}`,
            Accept: "application/json",
            // Without this, Lofty answers many failures with a 200.
            "X-Error-Status": "true",
          },
        },
        (res) => {
          const chunks = [];
          res.on("data", (chunk) => chunks.push(chunk));
          res.on("error", fail);
          res.on("end", () =>
            answer({
              status: res.statusCode,
              headers: res.headers,
              body: Buffer.concat(chunks).toString("utf8"),
            }),
          );
        },
      );
      req.setTimeout(60_000, () => req.destroy(new Error("no answer in 60 seconds")));
      req.on("error", fail);
      req.end();
    });
}

/**
 * Returns get(path), which answers { raw, data }: Lofty's exact text, and the
 * same text parsed. `paceMs` keeps us near 300 requests a minute; Lofty allows
 * 500 for each key.
 */
export function loftyReader({ send, sleep = sleepFor, paceMs = 200 }) {
  return async function get(path) {
    let problem = "";
    for (let attempt = 1; attempt <= MAX_TRIES; attempt++) {
      await sleep(paceMs);
      let res;
      try {
        res = await send(path);
      } catch (err) {
        problem = err instanceof Error ? err.message : String(err);
        await sleep(1000 * attempt);
        continue;
      }

      let data;
      try {
        data = JSON.parse(res.body);
      } catch {
        data = undefined;
      }
      const code = data?.code;
      const said = `status ${res.status}${code ? `, code ${code}` : ""}`;

      if (res.status === 401 || code === 200136 || code === 200077 || code === 20004) {
        throw new LoftyRefused(`Lofty refused the key or this address (${said}).`);
      }
      if (res.status === 429 || code === 20003) {
        problem = said;
        const wait = Number(res.headers["x-ratelimit-reset"]);
        await sleep(wait > 0 ? Math.min(wait, 120_000) : 60_000);
        continue;
      }
      if (res.status >= 500) {
        problem = said;
        await sleep(1000 * attempt);
        continue;
      }
      if (res.status !== 200 || code) throw new ReadFailed(said);
      if (data === undefined) throw new ReadFailed("the answer was not JSON");
      return { raw: res.body, data };
    }
    throw new ReadFailed(`failed ${MAX_TRIES} times: ${problem}`);
  };
}

function rowsIn(data, name) {
  const rows = name ? data?.[name] : data;
  // Null means none. A missing name means Lofty's answer is not the shape we
  // expect, and counting that as none would lose records without a word.
  if (rows === null) return [];
  if (!Array.isArray(rows)) throw new ReadFailed(`the answer has no list named "${name ?? "(top level)"}"`);
  return rows;
}

const totalIn = (data) => (data?._metadata ?? data?.get_metadata)?.total ?? null;

/** One answer that holds the whole list. */
export async function readList(get, path, name) {
  const { raw, data } = await get(path);
  return { pages: [{ path, raw }], rows: rowsIn(data, name), total: totalIn(data) };
}

/**
 * Every page of a list. It stops on an empty page, not a short one, because
 * Lofty may return fewer rows than were asked for.
 */
export async function readPages(get, path, name, limit) {
  const pages = [];
  const rows = [];
  let total = null;
  let last = "";
  for (;;) {
    const url = `${path}${path.includes("?") ? "&" : "?"}limit=${limit}&offset=${rows.length}`;
    const { raw, data } = await get(url);
    const found = rowsIn(data, name);
    total ??= totalIn(data);
    const text = JSON.stringify(found);
    if (found.length && text === last) throw new ReadFailed("Lofty sent the same page twice");
    last = text;
    pages.push({ path: url, raw });
    if (!found.length) return { pages, rows, total };
    rows.push(...found);
  }
}
