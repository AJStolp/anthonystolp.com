// Test only: an in-memory stand-in for the Supabase query builder calls this
// site makes. Every write lands in `tables`, so a test asserts on the rows
// rather than on the calls, and a query that drops a filter returns different
// rows. Inserted rows are also recorded per table in `inserts`.
//
// As in the real client, nothing runs until the query is awaited, and a write
// returns its rows only when select() was called after it.

import type { SupabaseClient } from "@supabase/supabase-js";

export type Row = Record<string, unknown>;
type Result = { data: unknown; error: { message: string; code?: string } | null };
type Op =
  | { kind: "select" }
  | { kind: "insert"; rows: Row[] }
  | { kind: "upsert"; rows: Row[]; key: string[]; ignoreDuplicates: boolean }
  | { kind: "update"; patch: Row }
  | { kind: "delete" };

export type FakeOptions = {
  // These tables answer every query with an error, as a missing table does.
  failTables?: string[];
  // The columns a table keeps unique, as its migration declares them.
  unique?: Record<string, string[]>;
  // Fails one kind of query on one table, e.g. "newsletter_sends:upsert". A
  // select can be narrowed to how its rows are read, e.g.
  // "funnel_leads:select:many" or "funnel_leads:select:maybeSingle".
  failOps?: Set<string>;
  // Every rpc answers with an error, as when the database is down.
  failRpc?: boolean;
};

export type FakeSupabase = ReturnType<typeof fakeSupabase>;

export function fakeSupabase(seed: Record<string, Row[]> = {}, opts: FakeOptions = {}) {
  const tables: Record<string, Row[]> = {};
  for (const [name, rows] of Object.entries(seed)) {
    tables[name] = rows.map((r) => ({ ...r }));
  }
  const inserts: Record<string, Row[]> = {};

  const same = (a: Row, b: Row, cols: string[]) => cols.every((c) => a[c] === b[c]);

  function from(table: string) {
    const rowsOf = () => (tables[table] ??= []);
    let op: Op = { kind: "select" };
    let returning = false;
    const filters: Array<(r: Row) => boolean> = [];
    const orders: Array<{ col: string; ascending: boolean }> = [];
    let first = 0;
    let last = Infinity;

    const matched = () => rowsOf().filter((r) => filters.every((f) => f(r)));

    function add(row: Row): Row {
      const added = { id: crypto.randomUUID(), ...row };
      rowsOf().push(added);
      (inserts[table] ??= []).push(added);
      return added;
    }

    function run(shape: "many" | "maybeSingle" | "single"): { rows: Row[]; error: Result["error"] } {
      const key = `${table}:${op.kind}`;
      if (
        opts.failTables?.includes(table) ||
        opts.failOps?.has(key) ||
        opts.failOps?.has(`${key}:${shape}`)
      ) {
        return { rows: [], error: { message: `${table} unavailable` } };
      }
      switch (op.kind) {
        case "select": {
          const out = [...matched()].sort((a, b) => {
            for (const { col, ascending } of orders) {
              const x = String(a[col]);
              const y = String(b[col]);
              if (x !== y) return (x < y ? -1 : 1) * (ascending ? 1 : -1);
            }
            return 0;
          });
          return { rows: out.slice(first, last + 1), error: null };
        }
        case "insert": {
          const key = opts.unique?.[table];
          if (key && op.rows.some((n) => rowsOf().some((r) => same(r, n, key)))) {
            return { rows: [], error: { code: "23505", message: "duplicate key value" } };
          }
          return { rows: op.rows.map(add), error: null };
        }
        case "upsert": {
          const { rows, key, ignoreDuplicates } = op;
          // Postgres refuses ON CONFLICT on columns that are not unique.
          if (JSON.stringify(opts.unique?.[table]) !== JSON.stringify(key)) {
            return { rows: [], error: { code: "42P10", message: "no unique constraint matches" } };
          }
          const written: Row[] = [];
          for (const row of rows) {
            const existing = rowsOf().find((r) => same(r, row, key));
            if (!existing) written.push(add(row));
            else if (!ignoreDuplicates) written.push(Object.assign(existing, row));
          }
          return { rows: written, error: null };
        }
        case "update": {
          const out = matched();
          for (const r of out) Object.assign(r, op.patch);
          return { rows: out, error: null };
        }
        case "delete": {
          const out = matched();
          tables[table] = rowsOf().filter((r) => !out.includes(r));
          return { rows: out, error: null };
        }
      }
    }

    function result(shape: "many" | "maybeSingle" | "single"): Result {
      const { rows, error } = run(shape);
      if (error) return { data: null, error };
      const out = rows.map((r) => ({ ...r }));
      if (shape === "single" && out.length !== 1) {
        // PostgREST's code for .single() matching no row, or more than one.
        return { data: null, error: { code: "PGRST116", message: `expected one row, got ${out.length}` } };
      }
      if (shape !== "many") return { data: out[0] ?? null, error: null };
      return { data: op.kind === "select" || returning ? out : null, error: null };
    }

    const list = (rows: Row | Row[]) => (Array.isArray(rows) ? rows : [rows]);
    const where = (f: (r: Row) => boolean) => (filters.push(f), builder);
    const builder = {
      select: () => ((returning = true), builder),
      insert: (rows: Row | Row[]) => ((op = { kind: "insert", rows: list(rows) }), builder),
      upsert: (rows: Row | Row[], o: { onConflict: string; ignoreDuplicates?: boolean }) => {
        op = {
          kind: "upsert",
          rows: list(rows),
          key: o.onConflict.split(","),
          ignoreDuplicates: o.ignoreDuplicates ?? false,
        };
        return builder;
      },
      update: (patch: Row) => ((op = { kind: "update", patch }), builder),
      delete: () => ((op = { kind: "delete" }), builder),
      eq: (col: string, val: unknown) => where((r) => r[col] === val),
      is: (col: string, val: null) => where((r) => (r[col] ?? null) === val),
      not: (col: string, operator: string, val: null) => {
        if (operator !== "is" || val !== null) throw new Error(`fake: unsupported not(${operator})`);
        return where((r) => r[col] != null);
      },
      in: (col: string, vals: unknown[]) => where((r) => vals.includes(r[col])),
      gt: (col: string, val: unknown) => where((r) => String(r[col]) > String(val)),
      lt: (col: string, val: unknown) => where((r) => String(r[col]) < String(val)),
      order: (col: string, o?: { ascending?: boolean }) => (
        orders.push({ col, ascending: o?.ascending ?? true }), builder
      ),
      limit: (n: number) => ((last = first + n - 1), builder),
      range: (a: number, b: number) => ((first = a), (last = b), builder),
      maybeSingle: async () => result("maybeSingle"),
      single: async () => result("single"),
      then: (resolve: (r: Result) => unknown, reject?: (e: unknown) => unknown) =>
        Promise.resolve()
          .then(() => result("many"))
          .then(resolve, reject),
    };
    return builder;
  }

  // The rate limiter's increment_rate_limit, as 0009_rate_limits.sql keeps
  // it: a count per key, true while it is at or under p_max. The fake has one
  // window, as long as the fake lives. Each key's count is in `rateLimits`.
  const rateLimits: Record<string, number> = {};
  const rpc = async (name: string, args: { p_key: string; p_max: number }) => {
    if (name !== "increment_rate_limit") throw new Error(`fake: unsupported rpc ${name}`);
    if (opts.failRpc) return { data: null, error: { message: "rpc unavailable" } };
    rateLimits[args.p_key] = (rateLimits[args.p_key] ?? 0) + 1;
    return { data: rateLimits[args.p_key]! <= args.p_max, error: null };
  };

  const client = { from, rpc } as unknown as SupabaseClient;
  return { client, tables, inserts, rateLimits };
}
