import { z } from "zod";
import { fillTokens } from "./tokens";

/**
 * A content file's default export, parsed by its schema, with every {token} filled (T-207). A page
 * imports its file and reads it through this, so copy that breaks its schema fails the build,
 * never the page, and `content:check` has already said which file and why.
 *
 *   import raw from "@content/pages/sell";
 *   const copy = load(SellPage, raw, "pages/sell.ts");
 */
export function load<S extends z.ZodType>(schema: S, raw: unknown, file: string): z.output<S> {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new Error(`content/${file}:\n${z.prettifyError(parsed.error)}`);
  return fill(parsed.data) as z.output<S>;
}

function fill(value: unknown): unknown {
  if (typeof value === "string") return fillTokens(value);
  if (Array.isArray(value)) return value.map(fill);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, k === "href" ? v : fill(v)]));
  }
  return value;
}
