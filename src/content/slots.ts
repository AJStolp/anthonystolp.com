import { z } from "zod";
import { TOKENS } from "./tokens";

/**
 * Copy with a slot the page fills from what only it knows, such as `{town}` in "Get new {town}
 * listings first": the town a card or a template page is for, a listing's address, the year, a
 * team member's first name (T-212, T-213). The agent profile's tokens ({cell}, {name}, ...) may
 * sit beside it as in any copy.
 *
 * `SlotText("town")` accepts "Homes in {town}" and refuses any `{word}` that is neither a token
 * nor one of the slots named, so a misspelled slot fails `content:check` instead of reaching the
 * page. `load()` fills the tokens and leaves each slot as it is, for the page or component to fill
 * with `fillSlots`.
 */
export function SlotText(...slots: string[]) {
  return z
    .string()
    .min(1)
    .superRefine((text, ctx) => {
      for (const [, name] of text.matchAll(/\{([^}]*)\}/g)) {
        if (Object.hasOwn(TOKENS, name) || slots.includes(name)) continue;
        const allowed = [...Object.keys(TOKENS), ...slots].map((t) => `{${t}}`).join(", ");
        ctx.addIssue({ code: "custom", message: `unknown token {${name}}: this copy may use ${allowed}` });
      }
    });
}

/**
 * `text` with each `{slot}` it is given replaced by that value, as often as it appears. A slot it
 * is not given stays as it is, and a value is never read as a slot.
 */
export function fillSlots(text: string, values: Record<string, string | number>): string {
  return text.replace(/\{([^}]*)\}/g, (whole, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : whole,
  );
}
