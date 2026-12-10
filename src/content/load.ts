import { z } from "zod";
import { fillTokens } from "./tokens";

/**
 * A content file's default export, parsed by its schema, with every {token} filled (T-207), in its
 * words and in its call and text links (T-221). A page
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

function fill(value: unknown, key?: string): unknown {
  if (typeof value === "string") return key === "href" ? fillHref(value) : fillTokens(value);
  if (Array.isArray(value)) return value.map((v) => fill(v));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fill(v, k)]));
  }
  return value;
}

/**
 * A call or text link from copy, `tel:{cell}` or `sms:{cell}?body=Hi Anthony, `, with its tokens
 * filled and written the way every call and text link on the site is: "tel:+12624837932", and
 * "sms:+12624837932?&body=Hi%20Anthony%2C%20", the form that opens the messages app with the text
 * filled in on both iPhone and Android (T-221). Every other href is left as it is written.
 */
export function fillHref(href: string): string {
  const link = /^(tel|sms):([^?]*)(?:\?(.*))?$/.exec(fillTokens(href));
  if (!link) return href;
  const [, scheme, number, query = ""] = link;
  const digits = number.replace(/\D/g, "");
  const to = number.trim().startsWith("+") ? `+${digits}` : `+1${digits}`;
  if (scheme === "tel") return `tel:${to}`;
  const body = /(?:^|&)body=(.*)$/.exec(query)?.[1];
  return body ? `sms:${to}?&body=${encodeURIComponent(decoded(body))}` : `sms:${to}`;
}

/** A body written plainly, or already escaped. */
function decoded(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
